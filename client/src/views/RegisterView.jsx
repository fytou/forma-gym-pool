import React, { useState, useEffect, useRef } from 'react';
import { 
  UserPlus, 
  Camera, 
  Upload, 
  RefreshCw, 
  CheckCircle2, 
  Dumbbell, 
  Waves, 
  CreditCard,
  Printer,
  Sparkles,
  AlertCircle,
  Search,
  Snowflake,
  Zap,
  Users,
  ArrowRight
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { 
  getPackages, 
  registerMember, 
  getMembers, 
  getStatusBadge, 
  getQrCode,
  formatRupiah, 
  formatDateIndo,
  getWibDateToday,
  addDaysToDateStr
} from '../utils/api';
import MemberCardModal from '../components/MemberCardModal';
import RenewModal from '../components/RenewModal';

export default function RegisterView({ onSuccess }) {
  // Tab mode: 'new' (Daftar Member Baru) | 'renew' (Perpanjang Member Lama)
  const [registerMode, setRegisterMode] = useState('new');

  const [packages, setPackages] = useState([]);
  const [nama, setNama] = useState('');
  const [noHp, setNoHp] = useState('');
  const [nik, setNik] = useState('');
  const [selectedPkgId, setSelectedPkgId] = useState('');
  const [activationMode, setActivationMode] = useState('immediate'); // 'immediate' | 'first_checkin'
  const [startDate, setStartDate] = useState(() => getWibDateToday());
  const [paymentMethod, setPaymentMethod] = useState('Tunai');

  // Photo handling: webcam snapshot, file upload, or preset
  const [photoType, setPhotoType] = useState('preset'); // 'webcam', 'upload', 'preset'
  const [photoData, setPhotoData] = useState('https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&auto=format&fit=crop&q=80');
  const [photoFile, setPhotoFile] = useState(null);
  const [webcamStreaming, setWebcamStreaming] = useState(false);

  const videoRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const isSubmittingRef = useRef(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [newlyCreatedMember, setNewlyCreatedMember] = useState(null);
  const [generatedQrImage, setGeneratedQrImage] = useState(null);

  // Smart duplicate match check while typing in New Member form
  const [duplicateMatches, setDuplicateMatches] = useState([]);

  // Existing members tab state ('renew' mode)
  const [existingMembers, setExistingMembers] = useState([]);
  const [existingSearch, setExistingSearch] = useState('');
  const [existingStatusFilter, setExistingStatusFilter] = useState('Expired');
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [renewTargetMember, setRenewTargetMember] = useState(null);
  const [renewSuccessMsg, setRenewSuccessMsg] = useState('');
  const [cardMember, setCardMember] = useState(null);
  const [cardQrImage, setCardQrImage] = useState(null);

  useEffect(() => {
    setStartDate(getWibDateToday());

    async function loadData() {
      try {
        const res = await getPackages();
        if (res.success && res.data.length > 0) {
          setPackages(res.data);
          setSelectedPkgId(res.data[0].id_paket);
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadData();

    return () => {
      stopWebcam();
    };
  }, []);

  // Load existing members when in 'renew' mode or filter changes
  const fetchExistingMembers = async () => {
    setLoadingExisting(true);
    try {
      const res = await getMembers(existingSearch, existingStatusFilter);
      if (res.success) {
        setExistingMembers(res.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingExisting(false);
    }
  };

  useEffect(() => {
    if (registerMode === 'renew') {
      fetchExistingMembers();
    }
  }, [registerMode, existingSearch, existingStatusFilter]);

  // Debounced duplicate check when typing nama or noHp
  useEffect(() => {
    if (registerMode !== 'new') return;
    const q = noHp.trim().length >= 5 ? noHp.trim() : (nama.trim().length >= 4 ? nama.trim() : '');
    if (!q) {
      setDuplicateMatches([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await getMembers(q, 'Semua');
        if (res.success && Array.isArray(res.data)) {
          setDuplicateMatches(res.data.slice(0, 3));
        }
      } catch (e) {
        // ignore search errors
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [nama, noHp, registerMode]);

  const selectedPackage = packages.find(p => p.id_paket === Number(selectedPkgId));

  // Compute expiration date preview
  let calculatedEndDate = '';
  if (startDate && selectedPackage && activationMode === 'immediate') {
    calculatedEndDate = addDaysToDateStr(startDate, Number(selectedPackage.durasi));
  }

  // Webcam controls
  const startWebcam = async () => {
    setPhotoType('webcam');
    setError('');
    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: 'user'
          }
        });
      } catch (errConstraint) {
        console.warn('Fallback to basic video constraint:', errConstraint);
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
      }

      mediaStreamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch (playErr) {
          console.warn('Video auto-play warning:', playErr);
        }
      }

      setWebcamStreaming(true);
    } catch (err) {
      console.error('Webcam access error:', err);
      setError('Kamera tidak dapat diakses (izin kamera ditolak atau kamera sedang dipakai aplikasi lain). Silakan izinkan browser atau gunakan upload foto.');
      setPhotoType('preset');
      setWebcamStreaming(false);
    }
  };

  const stopWebcam = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => {
        try {
          track.stop();
        } catch (e) {}
      });
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setWebcamStreaming(false);
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const w = video.videoWidth || 320;
    const h = video.videoHeight || 320;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setPhotoData(dataUrl);
    setPhotoFile(null);
    stopWebcam();
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      setPhotoFile(file);
      setPhotoData(URL.createObjectURL(file));
      setPhotoType('upload');
      stopWebcam();
    }
  };

  const avatarPresets = [
    { label: 'Pria 1', url: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&auto=format&fit=crop&q=80' },
    { label: 'Wanita 1', url: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&auto=format&fit=crop&q=80' },
    { label: 'Pria 2', url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80' },
    { label: 'Wanita 2', url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80' },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingRef.current || loading) return;
    if (!nama.trim() || !noHp.trim() || !selectedPkgId) {
      setError('Mohon lengkapi nama, nomor HP, dan pilihan paket');
      return;
    }

    isSubmittingRef.current = true;
    setLoading(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('nama', nama.trim());
      formData.append('no_hp', noHp.trim());
      formData.append('nik', nik.trim());
      formData.append('paket_id', selectedPkgId);
      formData.append('activation_mode', activationMode);
      formData.append('bekukan_awal', activationMode === 'first_checkin' ? 'true' : 'false');
      if (activationMode === 'immediate') {
        formData.append('tanggal_mulai', startDate);
      }
      formData.append('metode_bayar', paymentMethod);

      if (photoFile) {
        formData.append('foto_file', photoFile);
      } else {
        formData.append('foto_data', photoData);
      }

      const res = await registerMember(formData);

      if (res.success) {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 }
        });

        setNewlyCreatedMember(res.data);
        setGeneratedQrImage(res.qr_image);

        // Reset form
        setNama('');
        setNoHp('');
        setNik('');
        setDuplicateMatches([]);
        setActivationMode('immediate');
      } else {
        setError(res.message || 'Gagal mendaftarkan member');
      }
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan sistem');
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const handleOpenCard = async (member) => {
    try {
      const res = await getQrCode(member.qr_code);
      if (res.success) setCardQrImage(res.qr);
      setCardMember(member);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="no-print space-y-6">
        {/* Title & Mode Switcher */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center space-x-2">
              {registerMode === 'new' ? (
                <UserPlus className="w-6 h-6 text-[#c5a059]" />
              ) : (
                <RefreshCw className="w-6 h-6 text-[#c5a059]" />
              )}
              <span>{registerMode === 'new' ? 'Pendaftaran Member Baru' : 'Perpanjang Member Lama'}</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {registerMode === 'new'
                ? 'Isi data member baru, pilih paket, dan tentukan apakah langsung aktif atau dibekukan hingga check-in pertama.'
                : 'Jika member sudah pernah daftar (termasuk yang sudah expired), perpanjang paketnya di sini tanpa perlu bikin ID member baru.'}
            </p>
          </div>

          {/* Switcher Pills */}
          <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm flex items-center space-x-1 self-start md:self-auto">
            <button
              type="button"
              onClick={() => {
                setRegisterMode('new');
                setRenewSuccessMsg('');
              }}
              className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition ${
                registerMode === 'new'
                  ? 'bg-slate-900 text-[#dfc185] shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Member Baru</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRegisterMode('renew');
                stopWebcam();
              }}
              className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition ${
                registerMode === 'renew'
                  ? 'bg-[#c5a059] text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Perpanjang Member Lama</span>
            </button>
          </div>
        </div>

        {/* ============================================================== */}
        {/* MODE A: PENDAFTARAN MEMBER BARU                                */}
        {/* ============================================================== */}
        {registerMode === 'new' && (
          <>
            {error && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Main Form Box */}
            <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-6 md:p-8 space-y-6">
                {/* Section 1: Profil Member & Foto */}
                <div>
                  <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 pb-2 border-b border-slate-100 flex items-center space-x-2">
                    <span className="w-5 h-5 rounded-full bg-[#c5a059]/20 text-[#967434] text-[11px] font-bold flex items-center justify-center">1</span>
                    <span>Identitas & Foto Member</span>
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                    {/* Photo selector box */}
                    <div className="md:col-span-4 flex flex-col items-center bg-slate-50 p-4 rounded-2xl border border-slate-200">
                      <div className="w-28 h-28 rounded-2xl overflow-hidden border-2 border-[#c5a059] shadow-md bg-slate-200 mb-3 relative flex items-center justify-center">
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className={`w-full h-full object-cover ${webcamStreaming ? 'block' : 'hidden'}`}
                        />
                        {!webcamStreaming && (
                          <img src={photoData} alt="Preview" className="w-full h-full object-cover" />
                        )}
                      </div>

                      {webcamStreaming ? (
                        <div className="space-y-1.5 w-full">
                          <button
                            type="button"
                            onClick={capturePhoto}
                            className="w-full py-1.5 px-3 bg-[#c5a059] hover:bg-[#b89047] text-slate-950 font-bold rounded-lg text-xs shadow"
                          >
                            Ambil Foto (Capture)
                          </button>
                          <button
                            type="button"
                            onClick={stopWebcam}
                            className="w-full py-1 px-3 bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <div className="w-full space-y-2">
                          <div className="flex space-x-2">
                            <button
                              type="button"
                              onClick={startWebcam}
                              className="flex-1 py-1.5 px-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center justify-center space-x-1"
                            >
                              <Camera className="w-3.5 h-3.5 text-[#dfc185]" />
                              <span>Webcam</span>
                            </button>
                            <label className="flex-1 py-1.5 px-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-semibold cursor-pointer flex items-center justify-center space-x-1 text-center">
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload</span>
                              <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                            </label>
                          </div>

                          {/* Presets */}
                          <div className="pt-2 border-t border-slate-200">
                            <span className="text-[10px] text-slate-400 block mb-1">Preset Cepat:</span>
                            <div className="grid grid-cols-4 gap-1.5">
                              {avatarPresets.map((p, idx) => (
                                <img
                                  key={idx}
                                  src={p.url}
                                  alt={p.label}
                                  onClick={() => { setPhotoData(p.url); setPhotoFile(null); }}
                                  className={`w-9 h-9 rounded-lg object-cover cursor-pointer border-2 transition ${
                                    photoData === p.url ? 'border-[#c5a059] scale-105' : 'border-slate-300 opacity-70 hover:opacity-100'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Identity Form Inputs */}
                    <div className="md:col-span-8 space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                          Nama Lengkap Member <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={nama}
                          onChange={(e) => setNama(e.target.value)}
                          placeholder="Contoh: Roid Fitrah, Siti Rahma..."
                          className="w-full px-4 py-3 text-sm font-semibold rounded-xl border border-slate-300 focus:ring-2 focus:ring-[#c5a059] focus:outline-none"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                          Nomor WhatsApp / HP <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="tel"
                          value={noHp}
                          onChange={(e) => setNoHp(e.target.value)}
                          placeholder="Contoh: 081234567890"
                          className="w-full px-4 py-3 text-sm font-semibold rounded-xl border border-slate-300 focus:ring-2 focus:ring-[#c5a059] focus:outline-none font-mono"
                          required
                        />
                        <span className="text-[11px] text-slate-400 mt-1 block">
                          Format nomor Indonesia aktif untuk konfirmasi keanggotaan & WhatsApp
                        </span>
                      </div>

                      {/* Smart Duplicate Member Alert -> Offer 1-Click Renew */}
                      {duplicateMatches.length > 0 && (
                        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 space-y-2 text-xs">
                          <div className="flex items-center space-x-2 text-amber-900 font-bold">
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>Data mirip sudah terdaftar di sistem! Tidak perlu bikin ID member baru:</span>
                          </div>
                          <div className="space-y-1.5">
                            {duplicateMatches.map((dm) => {
                              const badge = getStatusBadge(dm.status);
                              return (
                                <div key={dm.id_member} className="bg-white p-2.5 rounded-lg border border-amber-200 flex items-center justify-between gap-2">
                                  <div className="flex items-center space-x-2.5 min-w-0">
                                    <img
                                      src={dm.foto || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200'}
                                      alt={dm.nama}
                                      className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
                                    />
                                    <div className="truncate">
                                      <span className="font-bold text-slate-900 block truncate">{dm.nama}</span>
                                      <div className="flex items-center space-x-1.5 text-[10px] text-slate-500 font-mono">
                                        <span>{dm.id_member}</span>
                                        <span>•</span>
                                        <span>{dm.no_hp}</span>
                                        <span className={`px-1.5 py-0.2 rounded font-sans font-bold border ${badge.bg}`}>
                                          {badge.label}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setRenewTargetMember(dm)}
                                    className="px-3 py-1.5 bg-[#c5a059] hover:bg-[#b89047] text-slate-950 font-black rounded-lg text-[11px] shrink-0 transition shadow-sm"
                                  >
                                    Perpanjang Ini
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                          Nomor KTP / NIK <span className="text-slate-400 font-normal">(16 Digit)</span>
                        </label>
                        <input
                          type="text"
                          value={nik}
                          onChange={(e) => setNik(e.target.value.replace(/\D/g, '').slice(0, 16))}
                          placeholder="Contoh: 3277025505870024"
                          className="w-full px-4 py-3 text-sm font-semibold rounded-xl border border-slate-300 focus:ring-2 focus:ring-[#c5a059] focus:outline-none font-mono"
                          maxLength={16}
                        />
                        <span className="text-[11px] text-slate-400 mt-1 block">
                          Nomor Induk Kependudukan resmi untuk verifikasi kartu member
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Paket Keanggotaan */}
                <div>
                  <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 pb-2 border-b border-slate-100 flex items-center space-x-2">
                    <span className="w-5 h-5 rounded-full bg-[#c5a059]/20 text-[#967434] text-[11px] font-bold flex items-center justify-center">2</span>
                    <span>Pilih Paket Keanggotaan</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {packages.map((pkg) => {
                      const isSelected = Number(selectedPkgId) === pkg.id_paket;
                      return (
                        <div
                          key={pkg.id_paket}
                          onClick={() => setSelectedPkgId(pkg.id_paket)}
                          className={`p-4 rounded-xl border-2 cursor-pointer transition flex flex-col justify-between ${
                            isSelected
                              ? 'border-[#c5a059] bg-[#c5a059]/10 shadow-md ring-2 ring-[#c5a059]/20'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="font-extrabold text-sm text-slate-900">{pkg.nama_paket}</span>
                              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                pkg.fasilitas === 'Gym+Pool' ? 'bg-[#c5a059]/20 text-[#967434]' :
                                pkg.fasilitas === 'Pool' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-800'
                              }`}>
                                {pkg.fasilitas}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-1">{pkg.durasi_label}</p>
                            {pkg.deskripsi && (
                              <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{pkg.deskripsi}</p>
                            )}
                          </div>

                          <div className="mt-4 pt-2 border-t border-slate-100 flex items-baseline justify-between">
                            <span className="text-base font-black text-[#967434] font-mono">
                              {formatRupiah(pkg.harga)}
                            </span>
                            {isSelected && (
                              <CheckCircle2 className="w-5 h-5 text-[#c5a059]" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Section 3: Periode & Pembayaran */}
                <div>
                  <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 pb-2 border-b border-slate-100 flex items-center space-x-2">
                    <span className="w-5 h-5 rounded-full bg-[#c5a059]/20 text-[#967434] text-[11px] font-bold flex items-center justify-center">3</span>
                    <span>Periode Aktif & Pembayaran</span>
                  </h3>

                  {/* Mode Aktivasi Choice */}
                  <div className="mb-4">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Mulai Hitungan Masa Aktif
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setActivationMode('immediate')}
                        className={`p-3.5 rounded-xl border-2 text-left transition flex items-start space-x-3 ${
                          activationMode === 'immediate'
                            ? 'border-[#c5a059] bg-[#c5a059]/10 shadow-sm'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          activationMode === 'immediate' ? 'bg-[#c5a059] text-slate-950' : 'bg-slate-100 text-slate-500'
                        }`}>
                          <Zap className="w-5 h-5" />
                        </div>
                        <div>
                          <span className="text-xs font-black text-slate-900 block">Aktifkan Langsung</span>
                          <span className="text-[11px] text-slate-500 block mt-0.5">
                            Masa aktif mulai berjalan sesuai Tanggal Mulai yang dipilih.
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActivationMode('first_checkin')}
                        className={`p-3.5 rounded-xl border-2 text-left transition flex items-start space-x-3 ${
                          activationMode === 'first_checkin'
                            ? 'border-sky-500 bg-sky-50 shadow-sm'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          activationMode === 'first_checkin' ? 'bg-sky-500 text-white' : 'bg-slate-100 text-slate-500'
                        }`}>
                          <Snowflake className="w-5 h-5" />
                        </div>
                        <div>
                          <span className="text-xs font-black text-slate-900 block">Bekukan Dulu (Aktif Saat Check-in Pertama)</span>
                          <span className="text-[11px] text-slate-500 block mt-0.5">
                            Cocok jika daftar hari ini tapi baru latihan besok/nanti. Hari baru dihitung saat scan check-in awal!
                          </span>
                        </div>
                      </button>
                    </div>
                  </div>

                  {activationMode === 'immediate' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                          Tanggal Mulai
                        </label>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="w-full px-3 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 focus:ring-2 focus:ring-[#c5a059]"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                          Berakhir Pada (Auto)
                        </label>
                        <div className="px-3 py-2.5 bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-[#967434]">
                          {calculatedEndDate ? formatDateIndo(calculatedEndDate) : '-'}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                          Metode Pembayaran
                        </label>
                        <select
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value)}
                          className="w-full px-3 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 focus:ring-2 focus:ring-[#c5a059] bg-white"
                        >
                          <option value="Tunai">Tunai / Cash</option>
                          <option value="Transfer Bank">Transfer Bank</option>
                          <option value="QRIS Manual">QRIS Manual</option>
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                      <div className="md:col-span-2 p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-start space-x-2.5">
                        <Snowflake className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="block">Status Awal: DIBEKUKAN (Menunggu Check-in Pertama)</strong>
                          <span className="text-[11px] text-sky-700 block mt-0.5">
                            Akses akan otomatis terbuka saat member melakukan scan Check-in pertama kali, dan masa aktif penuh{' '}
                            <strong>{selectedPackage?.durasi || 30} hari</strong> akan dihitung mulai hari check-in tersebut.
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                          Metode Pembayaran
                        </label>
                        <select
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value)}
                          className="w-full px-3 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 focus:ring-2 focus:ring-[#c5a059] bg-white"
                        >
                          <option value="Tunai">Tunai / Cash</option>
                          <option value="Transfer Bank">Transfer Bank</option>
                          <option value="QRIS Manual">QRIS Manual</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky Submit Footer */}
              <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-left">
                  <span className="text-xs text-slate-500">Total Tagihan:</span>
                  <div className="text-xl font-black text-slate-900 font-mono">
                    {selectedPackage ? formatRupiah(selectedPackage.harga) : 'Rp 0'}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || !selectedPackage}
                  className="w-full sm:w-auto px-8 py-3.5 bg-[#c5a059] hover:bg-[#b89047] text-slate-950 font-black rounded-xl shadow-lg shadow-[#c5a059]/30 transition active:scale-95 disabled:opacity-50 flex items-center justify-center space-x-2 text-sm"
                >
                  {loading ? (
                    <RefreshCw className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" />
                      <span>
                        {activationMode === 'first_checkin'
                          ? 'DAFTARKAN (BEKUKAN S/D CHECK-IN)'
                          : 'DAFTARKAN & TERBITKAN KARTU QR'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </>
        )}

        {/* ============================================================== */}
        {/* MODE B: PERPANJANG MEMBER LAMA (TANPA BIKIN MEMBER BARU)       */}
        {/* ============================================================== */}
        {registerMode === 'renew' && (
          <div className="space-y-4">
            {renewSuccessMsg && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{renewSuccessMsg}</span>
              </div>
            )}

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={existingSearch}
                    onChange={(e) => setExistingSearch(e.target.value)}
                    placeholder="Cari nama, No. HP, NIK, atau ID Member (MEM-...)..."
                    className="w-full pl-9 pr-4 py-2.5 text-xs font-medium rounded-xl border border-slate-300 focus:ring-2 focus:ring-[#c5a059] focus:outline-none"
                    autoFocus
                  />
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>

                <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 sm:pb-0">
                  {[
                    { id: 'Expired', label: 'Sudah Expired' },
                    { id: 'Expiring Soon', label: 'Akan Habis' },
                    { id: 'Semua', label: 'Semua Member' }
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setExistingStatusFilter(st.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                        existingStatusFilter === st.id
                          ? 'bg-slate-900 text-[#dfc185] shadow-sm'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* List of Existing Members */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              {loadingExisting ? (
                <div className="p-12 text-center text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto text-[#c5a059] mb-2" />
                  <span className="text-xs">Mencari data member terdaftar...</span>
                </div>
              ) : existingMembers.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                  <p className="text-sm font-bold text-slate-700">Tidak ada member ditemukan</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Coba pilih filter "Semua Member" atau ubah kata kunci pencarian. Jika memang belum pernah daftar, pilih tab "Member Baru".
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                  {existingMembers.map((m) => {
                    const badge = getStatusBadge(m.status);
                    return (
                      <div key={m.id_member} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition">
                        <div className="flex items-center space-x-3.5">
                          <img
                            src={m.foto || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200'}
                            alt={m.nama}
                            className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                          <div>
                            <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                              <span className="font-bold text-slate-900 text-sm">{m.nama}</span>
                              <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.bg}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`}></span>
                                <span>{badge.label}</span>
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 font-mono mt-0.5">
                              {m.id_member} • {m.no_hp}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Paket terakhir: <strong>{m.membership?.nama_paket || '-'}</strong>
                              {m.membership?.tanggal_berakhir && (
                                <span className="ml-1.5">
                                  ({m.status === 'Frozen' ? 'Dibekukan' : `s/d ${formatDateIndo(m.membership.tanggal_berakhir)}`})
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center space-x-2 self-end sm:self-auto">
                          <button
                            type="button"
                            onClick={() => handleOpenCard(m)}
                            className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center space-x-1.5 transition"
                            title="Lihat / Cetak Ulang Kartu QR"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Kartu QR</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setRenewTargetMember(m)}
                            className="px-4 py-2 rounded-xl bg-[#c5a059] hover:bg-[#b89047] text-slate-950 text-xs font-black shadow-sm flex items-center space-x-1.5 transition active:scale-95"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Perpanjang Paket</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Instant Print Card Modal popup after new member creation */}
      {newlyCreatedMember && (
        <MemberCardModal
          member={newlyCreatedMember}
          qrImage={generatedQrImage}
          onClose={() => setNewlyCreatedMember(null)}
        />
      )}

      {/* Reprint Card Modal in Renew mode */}
      {cardMember && (
        <MemberCardModal
          member={cardMember}
          qrImage={cardQrImage}
          onClose={() => setCardMember(null)}
        />
      )}

      {/* Renew Modal (works from both Duplicate Alert in Mode A and List in Mode B) */}
      {renewTargetMember && (
        <RenewModal
          member={renewTargetMember}
          onClose={() => setRenewTargetMember(null)}
          onSuccess={(msg) => {
            setRenewSuccessMsg(msg);
            setRegisterMode('renew');
            setNama('');
            setNoHp('');
            setNik('');
            setDuplicateMatches([]);
            fetchExistingMembers();
          }}
        />
      )}
    </div>
  );
}
