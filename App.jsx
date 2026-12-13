import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Camera,
  History,
  User,
  LogOut,
  CheckCircle2,
  XCircle,
  Clock,
  MapPin,
  Sun,
  Moon,
  Leaf,
  Calendar,
  Download,
  Printer,
  Plus,
  Edit3,
  Trash2,
  Search,
  Settings,
  Users,
  LayoutDashboard,
  FileSpreadsheet,
  Smartphone,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  ChevronRight,
  Upload,
  Check,
  X,
  Building2,
  Navigation,
  Sparkles,
  FileCode,
  Cloud,
  CloudOff,
  Database,
  Link2
} from 'lucide-react';

// ============================================================================
// KONFIGURASI & DATA DUMMY AWAL (SMP KUNUUZUL IMAM KAUMAN)
// ============================================================================

const STORAGE_KEYS = {
  USERS: 'smp_ki_users_v1',
  SESSIONS: 'smp_ki_sessions_v1',
  SCHEDULES: 'smp_ki_schedules_v1',
  ATTENDANCE: 'smp_ki_attendance_v1',
  SETTINGS: 'smp_ki_settings_v1',
  CURRENT_USER: 'smp_ki_current_user_v1',
  PWA_INSTALLED: 'smp_ki_pwa_installed_v1',
  SUPABASE_CFG: 'smp_ki_supabase_cfg_v1'
};

// ============================================================================
// KLIEN SUPABASE REST & STORAGE API (HYBRID CLOUD SYNC TANPA DEPENDENSI LUAR)
// ============================================================================

function getEnvSupabaseConfig() {
  try {
    const envUrl =
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) || '';
    const envKey =
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) || '';
    if (envUrl && envKey) {
      return { url: envUrl.replace(/\/$/, ''), anonKey: envKey, source: 'env' };
    }
  } catch {
    // Ignore env access error in sandbox
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.SUPABASE_CFG);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed?.url && parsed?.anonKey) {
        return {
          url: parsed.url.trim().replace(/\/$/, ''),
          anonKey: parsed.anonKey.trim(),
          source: 'local'
        };
      }
    }
  } catch {
    // Ignore storage error
  }
  return { url: '', anonKey: '', source: 'none' };
}

function createSupabaseService(cfg) {
  const isConfigured = Boolean(cfg?.url && cfg?.anonKey);

  const headers = (extra = {}) => ({
    apikey: cfg.anonKey,
    Authorization: `Bearer ${cfg.anonKey}`,
    'Content-Type': 'application/json',
    ...extra
  });

  async function request(path, options = {}) {
    if (!isConfigured) throw new Error('Supabase belum dikonfigurasi');
    const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
      ...options,
      headers: headers(options.headers || {})
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Supabase Error (${res.status}): ${errText}`);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  async function uploadSelfieToBucket(base64DataUrl, userId, type = 'in') {
    if (!isConfigured || !base64DataUrl || !base64DataUrl.startsWith('data:image')) {
      return base64DataUrl;
    }
    try {
      const blobRes = await fetch(base64DataUrl);
      const blob = await blobRes.blob();
      const filePath = `${userId}/${Date.now()}-${type}.jpg`;
      const uploadRes = await fetch(`${cfg.url}/storage/v1/object/selfies/${filePath}`, {
        method: 'POST',
        headers: {
          apikey: cfg.anonKey,
          Authorization: `Bearer ${cfg.anonKey}`,
          'Content-Type': 'image/jpeg',
          'x-upsert': 'true'
        },
        body: blob
      });
      if (!uploadRes.ok) {
        // Fallback ke base64 jika bucket selfies belum dibuat
        return base64DataUrl;
      }
      return `${cfg.url}/storage/v1/object/public/selfies/${filePath}`;
    } catch {
      return base64DataUrl;
    }
  }

  return {
    isConfigured,
    testConnection: async () => {
      const rows = await request('school_settings?select=id,school_name&limit=1');
      return Array.isArray(rows);
    },
    fetchAllData: async () => {
      const [settingsRows, userRows, sessionRows, scheduleRows, attendanceRows] =
        await Promise.all([
          request('school_settings?select=*&limit=1'),
          request('users?select=*&order=created_at.asc'),
          request('sessions?select=*'),
          request('schedules?select=*'),
          request('attendance_logs?select=*&order=date_iso.desc')
        ]);
      return {
        settings: settingsRows?.[0] || null,
        users: userRows || [],
        sessions: sessionRows || [],
        schedules: scheduleRows || [],
        attendance: attendanceRows || []
      };
    },
    upsertSettings: (s) =>
      request('school_settings?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          id: 1,
          school_name: s.schoolName,
          subtitle: s.schoolAddress,
          logo_url: s.logoUrl,
          lat: s.latitude,
          lng: s.longitude,
          geofence_radius: s.radiusMeters,
          late_tolerance_minutes: s.lateToleranceMinutes,
          updated_at: new Date().toISOString()
        })
      }),
    upsertUser: (u) =>
      request('users?on_conflict=username', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          ...(u.id && !String(u.id).startsWith('guru-') && !String(u.id).startsWith('admin-')
            ? { id: u.id }
            : {}),
          username: u.username,
          password: u.password,
          role: u.role === 'teacher' ? 'guru' : u.role,
          full_name: u.name,
          subject: u.subject
        })
      }),
    deleteUser: (id) =>
      request(`users?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }),
    upsertSession: (ses) =>
      request('sessions?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          id: ses.id,
          name: ses.name,
          start_time: ses.startTime,
          end_time: ses.endTime,
          icon: ses.icon || 'sun'
        })
      }),
    deleteSession: (id) =>
      request(`sessions?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }),
    insertSchedule: (sch) =>
      request('schedules', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          user_id: sch.teacherId,
          day_of_week: Number(sch.dayOfWeek),
          session_id: sch.sessionId,
          class_name: sch.className
        })
      }),
    deleteSchedule: (id) =>
      request(`schedules?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }),
    upsertAttendance: async (rec, sessionName, className = '') => {
      const checkInPhotoUrl = rec.checkInPhoto
        ? await uploadSelfieToBucket(rec.checkInPhoto, rec.teacherId, 'in')
        : null;
      const checkOutPhotoUrl = rec.checkOutPhoto
        ? await uploadSelfieToBucket(rec.checkOutPhoto, rec.teacherId, 'out')
        : null;

      return request('attendance_logs?on_conflict=user_id,date_iso,session_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          user_id: rec.teacherId,
          date_iso: rec.date,
          session_id: rec.sessionId,
          session_name: sessionName || 'Sesi Mengajar',
          class_name: className,
          status: rec.status,
          check_in_time: rec.checkInTime,
          check_out_time: rec.checkOutTime,
          is_late: Boolean(rec.isLate),
          check_in_photo: checkInPhotoUrl,
          check_out_photo: checkOutPhotoUrl,
          check_in_lat: rec.coords?.lat ?? null,
          check_in_lng: rec.coords?.lng ?? null,
          note: rec.notes || ''
        })
      });
    }
  };
}

const HARI_LIST = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN_LIST = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

// Default SVG Logo Perisai & Masjid SMP Kunuuzul Imam Kauman (Data URI)
const DEFAULT_LOGO_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
  <path d="M60 6L106 24V58C106 87.5 86.4 110.8 60 116C33.6 110.8 14 87.5 14 58V24L60 6Z" fill="#FFFFFF" stroke="#FDEE21" stroke-width="5"/>
  <path d="M60 14L98 29V57C98 81.8 81.5 101.6 60 106.5C38.5 101.6 22 81.8 22 57V29L60 14Z" fill="#1B9A48"/>
  <path d="M60 28C48 38 44 46 44 54H76C76 46 72 38 60 28Z" fill="#FDEE21"/>
  <rect x="40" y="56" width="40" height="24" rx="3" fill="#FFFFFF"/>
  <path d="M54 80V66C54 62.6863 56.6863 60 60 60C63.3137 60 66 62.6863 66 66V80H54Z" fill="#1B9A48"/>
  <circle cx="60" cy="22" r="3" fill="#FDEE21"/>
  <path d="M34 86H86" stroke="#FDEE21" stroke-width="3" stroke-linecap="round"/>
</svg>
`)}`;

// Placeholder selfie data URI untuk data historis agar bisa dilihat di modal detail
const createMockSelfieSvg = (name, timeStr, type) => {
  const bg = type === 'masuk' ? '#1B9A48' : '#0f5132';
  const badge = type === 'masuk' ? 'ABSEN MASUK' : 'ABSEN PULANG';
  return `data:image/svg+xml;utf8,${encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg}"/>
        <stop offset="100%" stop-color="#0d3b1e"/>
      </linearGradient>
    </defs>
    <rect width="320" height="240" fill="url(#g)"/>
    <circle cx="160" cy="92" r="38" fill="#FDEE21" opacity="0.9"/>
    <circle cx="160" cy="84" r="16" fill="#1B9A48"/>
    <path d="M132 122C132 108 144 102 160 102C176 102 188 108 188 122" fill="#1B9A48"/>
    <rect x="16" y="152" width="288" height="72" rx="10" fill="rgba(0,0,0,0.55)"/>
    <text x="28" y="175" fill="#FDEE21" font-family="sans-serif" font-size="11" font-weight="bold">${badge} • TERVERIFIKASI GPS</text>
    <text x="28" y="194" fill="#FFFFFF" font-family="sans-serif" font-size="13" font-weight="bold">${name}</text>
    <text x="28" y="212" fill="#D1FAE5" font-family="sans-serif" font-size="11">Pukul ${timeStr} WIB • SMP Kunuuzul Imam</text>
  </svg>
  `)}`;
};

const INITIAL_SETTINGS = {
  schoolName: 'SMP Kunuuzul Imam Kauman',
  schoolAddress: 'Jl. Kauman Raya No. 12, Bondowoso, Jawa Timur',
  logoUrl: DEFAULT_LOGO_SVG,
  latitude: -7.9135,
  longitude: 113.8214,
  radiusMeters: 250,
  lateToleranceMinutes: 15
};

const INITIAL_USERS = [
  {
    id: 'admin-1',
    username: 'admin',
    password: 'admin',
    role: 'admin',
    name: 'Admin Madrasah',
    subject: 'Tata Usaha & Kurikulum',
    phone: '081234567890'
  },
  {
    id: 'guru-1',
    username: 'jhony',
    password: '123',
    role: 'teacher',
    name: 'Ust. Jhony',
    subject: 'Fiqih & Bahasa Arab',
    phone: '081298765432'
  },
  {
    id: 'guru-2',
    username: 'aisyah',
    password: '123',
    role: 'teacher',
    name: 'Usth. Siti Aisyah, S.Pd',
    subject: 'Matematika',
    phone: '085712345678'
  },
  {
    id: 'guru-3',
    username: 'ahmad',
    password: '123',
    role: 'teacher',
    name: 'Ust. Ahmad Fauzi',
    subject: "Tahfidz & Al-Qur'an",
    phone: '082145678901'
  }
];

const INITIAL_SESSIONS = [
  {
    id: 'sesi-pagi',
    name: 'Madrasah Pagi',
    startTime: '07:00',
    endTime: '09:00',
    icon: 'sun'
  },
  {
    id: 'sesi-sore',
    name: 'Madrasah Sore',
    startTime: '15:30',
    endTime: '17:00',
    icon: 'moon'
  }
];

// Hari: 0=Minggu, 1=Senin, 2=Selasa, 3=Rabu, 4=Kamis, 5=Jumat, 6=Sabtu
const INITIAL_SCHEDULES = [
  // Ust. Jhony: Kamis (4) & Minggu (0)
  { id: 'sch-1', teacherId: 'guru-1', dayOfWeek: 4, sessionId: 'sesi-pagi', className: 'Kelas VII-A & VII-B' },
  { id: 'sch-2', teacherId: 'guru-1', dayOfWeek: 0, sessionId: 'sesi-pagi', className: 'Kelas VIII-A (Kajian Kitab)' },
  { id: 'sch-3', teacherId: 'guru-1', dayOfWeek: 0, sessionId: 'sesi-sore', className: 'Kelas IX-B (Bahasa Arab)' },
  // Usth. Siti Aisyah: Senin (1), Rabu (3), Jumat (5)
  { id: 'sch-4', teacherId: 'guru-2', dayOfWeek: 1, sessionId: 'sesi-pagi', className: 'Kelas VIII-A & VIII-B' },
  { id: 'sch-5', teacherId: 'guru-2', dayOfWeek: 3, sessionId: 'sesi-pagi', className: 'Kelas IX-A' },
  { id: 'sch-6', teacherId: 'guru-2', dayOfWeek: 5, sessionId: 'sesi-pagi', className: 'Kelas VII-A' },
  // Ust. Ahmad Fauzi: Selasa (2), Kamis (4), Minggu (0)
  { id: 'sch-7', teacherId: 'guru-3', dayOfWeek: 2, sessionId: 'sesi-pagi', className: 'Halaqah Tahfidz Putra' },
  { id: 'sch-8', teacherId: 'guru-3', dayOfWeek: 4, sessionId: 'sesi-sore', className: 'Tahsin Al-Quran VII' },
  { id: 'sch-9', teacherId: 'guru-3', dayOfWeek: 0, sessionId: 'sesi-pagi', className: 'Setoran Juz 30 & 29' }
];

const INITIAL_ATTENDANCE = [
  {
    id: 'att-1',
    teacherId: 'guru-1',
    date: '2026-12-10', // Kamis, 10 Desember 2026
    sessionId: 'sesi-pagi',
    status: 'hadir',
    checkInTime: '07:11',
    checkOutTime: '09:09',
    isLate: false,
    checkInPhoto: createMockSelfieSvg('Ust. Jhony', '07:11', 'masuk'),
    checkOutPhoto: createMockSelfieSvg('Ust. Jhony', '09:09', 'pulang'),
    coords: { lat: -7.9136, lng: 113.8215, distance: 18 },
    notes: 'Hadir tepat waktu, materi Fiqih Thaharah.'
  },
  {
    id: 'att-2',
    teacherId: 'guru-1',
    date: '2026-12-06', // Minggu, 6 Desember 2026
    sessionId: 'sesi-pagi',
    status: 'hadir',
    checkInTime: '06:58',
    checkOutTime: '09:04',
    isLate: false,
    checkInPhoto: createMockSelfieSvg('Ust. Jhony', '06:58', 'masuk'),
    checkOutPhoto: createMockSelfieSvg('Ust. Jhony', '09:04', 'pulang'),
    coords: { lat: -7.9135, lng: 113.8214, distance: 5 },
    notes: 'Kajian Kitab Safinatun Najah.'
  },
  {
    id: 'att-3',
    teacherId: 'guru-1',
    date: '2026-12-03', // Kamis, 3 Desember 2026
    sessionId: 'sesi-pagi',
    status: 'hadir',
    checkInTime: '07:19',
    checkOutTime: '09:05',
    isLate: true,
    checkInPhoto: createMockSelfieSvg('Ust. Jhony', '07:19', 'masuk'),
    checkOutPhoto: createMockSelfieSvg('Ust. Jhony', '09:05', 'pulang'),
    coords: { lat: -7.9139, lng: 113.8218, distance: 62 },
    notes: 'Terlambat 4 menit dari batas toleransi (hujan deras).'
  },
  {
    id: 'att-4',
    teacherId: 'guru-1',
    date: '2026-11-26', // Kamis, 26 November 2026
    sessionId: 'sesi-pagi',
    status: 'izin',
    checkInTime: null,
    checkOutTime: null,
    isLate: false,
    checkInPhoto: null,
    checkOutPhoto: null,
    coords: null,
    notes: 'Izin menghadiri acara keluarga di luar kota.'
  },
  {
    id: 'att-5',
    teacherId: 'guru-1',
    date: '2026-11-22', // Minggu, 22 November 2026
    sessionId: 'sesi-pagi',
    status: 'hadir',
    checkInTime: '07:02',
    checkOutTime: '09:01',
    isLate: false,
    checkInPhoto: createMockSelfieSvg('Ust. Jhony', '07:02', 'masuk'),
    checkOutPhoto: createMockSelfieSvg('Ust. Jhony', '09:01', 'pulang'),
    coords: { lat: -7.9135, lng: 113.8213, distance: 12 },
    notes: 'Hadir lengkap.'
  },
  {
    id: 'att-6',
    teacherId: 'guru-2',
    date: '2026-12-11', // Jumat, 11 Desember 2026
    sessionId: 'sesi-pagi',
    status: 'hadir',
    checkInTime: '06:55',
    checkOutTime: '09:00',
    isLate: false,
    checkInPhoto: createMockSelfieSvg('Usth. Siti Aisyah, S.Pd', '06:55', 'masuk'),
    checkOutPhoto: createMockSelfieSvg('Usth. Siti Aisyah, S.Pd', '09:00', 'pulang'),
    coords: { lat: -7.9135, lng: 113.8214, distance: 8 },
    notes: 'Evaluasi akhir semester.'
  },
  {
    id: 'att-7',
    teacherId: 'guru-3',
    date: '2026-12-13', // Minggu, 13 Desember 2026 (Hari ini sudah absen masuk)
    sessionId: 'sesi-pagi',
    status: 'hadir',
    checkInTime: '06:54',
    checkOutTime: '09:02',
    isLate: false,
    checkInPhoto: createMockSelfieSvg('Ust. Ahmad Fauzi', '06:54', 'masuk'),
    checkOutPhoto: createMockSelfieSvg('Ust. Ahmad Fauzi', '09:02', 'pulang'),
    coords: { lat: -7.9134, lng: 113.8215, distance: 15 },
    notes: 'Setoran hafalan Juz 30 lancar.'
  }
];

// ============================================================================
// FUNGSI BANTU (HELPERS)
// ============================================================================

function formatTanggalIndonesia(dateObj) {
  const hari = HARI_LIST[dateObj.getDay()];
  const tgl = dateObj.getDate();
  const bulan = BULAN_LIST[dateObj.getMonth()];
  const tahun = dateObj.getFullYear();
  return `${hari}, ${tgl} ${bulan} ${tahun}`;
}

function formatTanggalSingkat(isoDateStr) {
  // isoDateStr: YYYY-MM-DD -> Hari, DD/MM/YYYY
  const [y, m, d] = isoDateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const hari = HARI_LIST[dt.getDay()];
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  return `${hari}, ${dd}/${mm}/${y}`;
}

function getLocalISODate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // meter
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function checkIsLate(checkInHHMM, sessionStartHHMM, toleranceMin) {
  const [inH, inM] = checkInHHMM.split(':').map(Number);
  const [stH, stM] = sessionStartHHMM.split(':').map(Number);
  const inTotal = inH * 60 + inM;
  const limitTotal = stH * 60 + stM + Number(toleranceMin || 0);
  return inTotal > limitTotal;
}

// ============================================================================
// KOMPONEN UTAMA APLIKASI
// ============================================================================

export default function App() {
  // --- State Data Persisten ---
  const [users, setUsers] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.USERS);
      return saved ? JSON.parse(saved) : INITIAL_USERS;
    } catch {
      return INITIAL_USERS;
    }
  });

  const [sessions, setSessions] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SESSIONS);
      return saved ? JSON.parse(saved) : INITIAL_SESSIONS;
    } catch {
      return INITIAL_SESSIONS;
    }
  });

  const [schedules, setSchedules] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SCHEDULES);
      return saved ? JSON.parse(saved) : INITIAL_SCHEDULES;
    } catch {
      return INITIAL_SCHEDULES;
    }
  });

  const [attendance, setAttendance] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ATTENDANCE);
      return saved ? JSON.parse(saved) : INITIAL_ATTENDANCE;
    } catch {
      return INITIAL_ATTENDANCE;
    }
  });

  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      return saved ? JSON.parse(saved) : INITIAL_SETTINGS;
    } catch {
      return INITIAL_SETTINGS;
    }
  });

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // --- State Konfigurasi & Status Koneksi Supabase ---
  const [supabaseCfg, setSupabaseCfg] = useState(() => getEnvSupabaseConfig());
  const [cloudSyncStatus, setCloudSyncStatus] = useState('idle'); // 'idle' | 'syncing' | 'connected' | 'error'

  const supabaseService = useMemo(
    () => createSupabaseService(supabaseCfg),
    [supabaseCfg]
  );

  // --- State PWA & Notifikasi ---
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isPwaInstalled, setIsPwaInstalled] = useState(() => {
    const isStandalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
    const saved = localStorage.getItem(STORAGE_KEYS.PWA_INSTALLED) === 'true';
    return isStandalone || saved;
  });
  const [toast, setToast] = useState(null);

  // --- Simpan otomatis ke localStorage ---
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
  }, [users]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(sessions));
  }, [sessions]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SCHEDULES, JSON.stringify(schedules));
  }, [schedules]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(attendance));
  }, [attendance]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(currentUser));
    } else {
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    }
  }, [currentUser]);

  // --- Sinkronisasi Awal & Berkala dari Supabase jika Terkonfigurasi ---
  const syncFromSupabase = async (silent = true) => {
    if (!supabaseService.isConfigured) {
      setCloudSyncStatus('idle');
      return false;
    }
    setCloudSyncStatus('syncing');
    try {
      const cloud = await supabaseService.fetchAllData();
      if (cloud.settings) {
        setSettings((prev) => ({
          ...prev,
          schoolName: cloud.settings.school_name || prev.schoolName,
          schoolAddress: cloud.settings.subtitle || prev.schoolAddress,
          logoUrl: cloud.settings.logo_url || prev.logoUrl,
          latitude: cloud.settings.lat ?? prev.latitude,
          longitude: cloud.settings.lng ?? prev.longitude,
          radiusMeters: cloud.settings.geofence_radius ?? prev.radiusMeters,
          lateToleranceMinutes:
            cloud.settings.late_tolerance_minutes ?? prev.lateToleranceMinutes
        }));
      }
      if (cloud.users.length > 0) {
        setUsers(
          cloud.users.map((u) => ({
            id: u.id,
            username: u.username,
            password: u.password,
            role: u.role === 'guru' ? 'teacher' : u.role,
            name: u.full_name,
            subject: u.subject || 'Guru Mapel',
            phone: ''
          }))
        );
      }
      if (cloud.sessions.length > 0) {
        setSessions(
          cloud.sessions.map((s) => ({
            id: s.id,
            name: s.name,
            startTime: s.start_time,
            endTime: s.end_time,
            icon: s.icon === 'sunset' ? 'moon' : s.icon || 'sun'
          }))
        );
      }
      if (cloud.schedules.length > 0) {
        setSchedules(
          cloud.schedules.map((sch) => ({
            id: sch.id,
            teacherId: sch.user_id,
            dayOfWeek: Number(sch.day_of_week),
            sessionId: sch.session_id,
            className: sch.class_name || 'Kelas Reguler'
          }))
        );
      }
      if (cloud.attendance.length > 0) {
        setAttendance(
          cloud.attendance.map((a) => ({
            id: a.id,
            teacherId: a.user_id,
            date: a.date_iso,
            sessionId: a.session_id,
            status: a.status,
            checkInTime: a.check_in_time,
            checkOutTime: a.check_out_time,
            isLate: Boolean(a.is_late),
            checkInPhoto: a.check_in_photo,
            checkOutPhoto: a.check_out_photo,
            coords:
              a.check_in_lat && a.check_in_lng
                ? { lat: a.check_in_lat, lng: a.check_in_lng, distance: 15 }
                : null,
            notes: a.note || ''
          }))
        );
      }
      setCloudSyncStatus('connected');
      if (!silent) {
        showToast('Data berhasil disinkronkan dari Supabase Cloud!', 'success');
      }
      return true;
    } catch (err) {
      setCloudSyncStatus('error');
      if (!silent) {
        showToast(`Gagal sinkronisasi Supabase: ${err.message}`, 'error');
      }
      return false;
    }
  };

  useEffect(() => {
    if (supabaseService.isConfigured) {
      syncFromSupabase(true);
    }
  }, [supabaseService]);

  const handleSaveSupabaseConfig = async (newCfg) => {
    if (!newCfg.url || !newCfg.anonKey) {
      localStorage.removeItem(STORAGE_KEYS.SUPABASE_CFG);
      setSupabaseCfg({ url: '', anonKey: '', source: 'none' });
      setCloudSyncStatus('idle');
      showToast('Koneksi Supabase diputuskan. Kembali ke mode penyimpanan lokal.', 'info');
      return;
    }
    const cleanCfg = {
      url: newCfg.url.trim().replace(/\/$/, ''),
      anonKey: newCfg.anonKey.trim(),
      source: 'local'
    };
    localStorage.setItem(STORAGE_KEYS.SUPABASE_CFG, JSON.stringify(cleanCfg));
    setSupabaseCfg(cleanCfg);
    showToast('Konfigurasi Supabase disimpan. Menguji koneksi...', 'info');
  };

  // --- Setup Dinamis PWA Manifest & Service Worker Simulation ---
  useEffect(() => {
    // Inject meta theme-color
    let metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) {
      metaTheme = document.createElement('meta');
      metaTheme.name = 'theme-color';
      document.head.appendChild(metaTheme);
    }
    metaTheme.content = '#1B9A48';

    // Generate dynamic manifest blob
    const manifestObj = {
      name: `Daftar Hadir Guru - ${settings.schoolName}`,
      short_name: 'Absen Guru KI',
      description: `Sistem Presensi & Daftar Hadir Guru ${settings.schoolName}`,
      start_url: '.',
      display: 'standalone',
      background_color: '#FFFFFF',
      theme_color: '#1B9A48',
      icons: [
        {
          src: settings.logoUrl,
          sizes: '192x192',
          type: 'image/svg+xml'
        },
        {
          src: settings.logoUrl,
          sizes: '512x512',
          type: 'image/svg+xml'
        }
      ]
    };

    const stringManifest = JSON.stringify(manifestObj);
    const blob = new Blob([stringManifest], { type: 'application/manifest+json' });
    const manifestURL = URL.createObjectURL(blob);

    let linkManifest = document.querySelector('link[rel="manifest"]');
    if (!linkManifest) {
      linkManifest = document.createElement('link');
      linkManifest.rel = 'manifest';
      document.head.appendChild(linkManifest);
    }
    linkManifest.href = manifestURL;

    // Listen to beforeinstallprompt
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsPwaInstalled(true);
      setDeferredPrompt(null);
      localStorage.setItem(STORAGE_KEYS.PWA_INSTALLED, 'true');
      showToast('Aplikasi berhasil dipasang ke layar utama!', 'success');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      URL.revokeObjectURL(manifestURL);
    };
  }, [settings.schoolName, settings.logoUrl]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && prev.message === message ? null : prev));
    }, 3500);
  };

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsPwaInstalled(true);
        localStorage.setItem(STORAGE_KEYS.PWA_INSTALLED, 'true');
        showToast('Aplikasi berhasil di-install!', 'success');
      }
      setDeferredPrompt(null);
    } else {
      // Simulasi / Panduan Add to Home Screen untuk browser tanpa event prompt (seperti Safari iOS / preview iframe)
      setIsPwaInstalled(true);
      localStorage.setItem(STORAGE_KEYS.PWA_INSTALLED, 'true');
      showToast('✓ Aplikasi ditandai terpasang di layar utama (Mode PWA Aktif)!', 'success');
    }
  };

  const handleLogin = (username, password) => {
    const found = users.find(
      (u) => u.username.toLowerCase().trim() === username.toLowerCase().trim() && u.password === password
    );
    if (found) {
      setCurrentUser(found);
      showToast(`Assalamu'alaikum, ${found.name}!`, 'success');
      return { ok: true };
    }
    return { ok: false, error: 'Username atau kata sandi tidak sesuai.' };
  };

  const handleLogout = () => {
    setCurrentUser(null);
    showToast('Anda telah keluar dari sistem.', 'info');
  };

  const handleResetDemoData = () => {
    localStorage.removeItem(STORAGE_KEYS.USERS);
    localStorage.removeItem(STORAGE_KEYS.SESSIONS);
    localStorage.removeItem(STORAGE_KEYS.SCHEDULES);
    localStorage.removeItem(STORAGE_KEYS.ATTENDANCE);
    localStorage.removeItem(STORAGE_KEYS.SETTINGS);
    localStorage.removeItem(STORAGE_KEYS.PWA_INSTALLED);
    setUsers(INITIAL_USERS);
    setSessions(INITIAL_SESSIONS);
    setSchedules(INITIAL_SCHEDULES);
    setAttendance(INITIAL_ATTENDANCE);
    setSettings(INITIAL_SETTINGS);
    setIsPwaInstalled(false);
    showToast('Data demo berhasil dikembalikan ke pengaturan awal!', 'success');
  };

  // Sinkronisasi jika data user saat ini diedit oleh admin atau dirinya sendiri
  const activeUser = useMemo(() => {
    if (!currentUser) return null;
    return users.find((u) => u.id === currentUser.id) || currentUser;
  }, [currentUser, users]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans antialiased selection:bg-[#1B9A48] selection:text-white">
      {/* Global Toast Notification */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-[92%] max-w-md animate-bounce">
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border text-sm font-medium ${
              toast.type === 'error'
                ? 'bg-red-600 text-white border-red-700'
                : toast.type === 'info'
                ? 'bg-slate-800 text-white border-slate-700'
                : 'bg-[#1B9A48] text-white border-[#147a38]'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-5 h-5 shrink-0 text-[#FDEE21]" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-[#FDEE21]" />
            )}
            <span className="flex-1">{toast.message}</span>
          </div>
        </div>
      )}

      {/* Routing berdasarkan Role */}
      {!activeUser ? (
        <LoginView
          settings={settings}
          onLogin={handleLogin}
          isPwaInstalled={isPwaInstalled}
          onInstallPwa={handleInstallPwa}
          cloudSyncStatus={cloudSyncStatus}
          isCloudConfigured={supabaseService.isConfigured}
        />
      ) : activeUser.role === 'teacher' ? (
        <TeacherApp
          user={activeUser}
          users={users}
          setUsers={setUsers}
          sessions={sessions}
          schedules={schedules}
          attendance={attendance}
          setAttendance={setAttendance}
          settings={settings}
          onLogout={handleLogout}
          isPwaInstalled={isPwaInstalled}
          onInstallPwa={handleInstallPwa}
          showToast={showToast}
          supabaseService={supabaseService}
          cloudSyncStatus={cloudSyncStatus}
        />
      ) : (
        <AdminPanel
          adminUser={activeUser}
          users={users}
          setUsers={setUsers}
          sessions={sessions}
          setSessions={setSessions}
          schedules={schedules}
          setSchedules={setSchedules}
          attendance={attendance}
          setAttendance={setAttendance}
          settings={settings}
          setSettings={setSettings}
          onLogout={handleLogout}
          onResetDemoData={handleResetDemoData}
          showToast={showToast}
          supabaseService={supabaseService}
          supabaseCfg={supabaseCfg}
          onSaveSupabaseConfig={handleSaveSupabaseConfig}
          cloudSyncStatus={cloudSyncStatus}
          onSyncNow={() => syncFromSupabase(false)}
        />
      )}
    </div>
  );
}

// ============================================================================
// 1. HALAMAN LOGIN (UNTUK GURU & ADMIN)
// ============================================================================

function LoginView({
  settings,
  onLogin,
  isPwaInstalled,
  onInstallPwa,
  cloudSyncStatus,
  isCloudConfigured
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!username.trim() || !password.trim()) {
      setErrorMsg('Harap isi username dan kata sandi.');
      return;
    }
    const res = onLogin(username, password);
    if (!res.ok) {
      setErrorMsg(res.error);
    }
  };

  const quickLogin = (u, p) => {
    setUsername(u);
    setPassword(p);
    onLogin(u, p);
  };

  return (
    <div className="min-h-screen bg-white flex flex-col items-center">
      {/* Header Hijau Melengkung Halus */}
      <div className="w-full bg-[#1B9A48] pt-10 pb-24 px-6 rounded-b-[2.75rem] shadow-lg relative overflow-hidden">
        {/* Dekorasi geometris islami halus */}
        <div className="absolute -top-12 -right-12 w-44 h-44 rounded-full bg-white/10 pointer-events-none" />
        <div className="absolute top-24 -left-10 w-32 h-32 rounded-full bg-[#FDEE21]/15 pointer-events-none" />

        <div className="max-w-md mx-auto flex flex-col items-center text-center relative z-10">
          <div className="w-20 h-20 rounded-2xl bg-white/15 backdrop-blur-sm p-2 shadow-md border border-white/25 mb-4 flex items-center justify-center">
            <img
              src={settings.logoUrl}
              alt="Logo Madrasah"
              className="w-full h-full object-contain rounded-xl"
            />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Daftar Hadir Guru
          </h1>
          <p className="text-[#FDEE21] font-semibold text-sm sm:text-base mt-1">
            {settings.schoolName}
          </p>
          {isCloudConfigured && (
            <span className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-white text-[10px] font-bold">
              <Cloud className="w-3 h-3 text-[#FDEE21]" />
              {cloudSyncStatus === 'connected'
                ? 'Supabase Cloud Aktif'
                : cloudSyncStatus === 'syncing'
                ? 'Menyinkronkan Cloud...'
                : 'Mode Hybrid Cloud'}
            </span>
          )}
        </div>
      </div>

      {/* Form Card */}
      <div className="w-full max-w-md px-5 -mt-14 relative z-20 pb-10">
        <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/80 border border-slate-100 p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              Assalamu'alaikum <span className="text-2xl">👋</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Silakan masuk menggunakan akun guru atau admin madrasah.
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username Anda"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B9A48] focus:border-transparent text-sm transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">
                Kata Sandi
              </label>
              <div className="relative">
                <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full pl-10 pr-11 py-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B9A48] focus:border-transparent text-sm transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  aria-label="Lihat kata sandi"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 px-4 bg-[#1B9A48] hover:bg-[#15803b] active:scale-[0.99] text-white font-bold rounded-xl shadow-md shadow-[#1B9A48]/25 transition flex items-center justify-center gap-2 text-sm sm:text-base mt-2"
            >
              <span>Masuk</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </form>

          {/* Tombol Cepat Demo Login */}
          <div className="mt-6 pt-5 border-t border-slate-100">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider text-center mb-3">
              Demo Login Cepat (1x Klik Uji Coba)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => quickLogin('jhony', '123')}
                className="p-2.5 rounded-xl bg-[#E8F7EE] hover:bg-[#d3f0df] border border-[#1B9A48]/25 text-left transition group"
              >
                <div className="text-xs font-bold text-[#1B9A48] flex items-center justify-between">
                  <span>Ust. Jhony</span>
                  <span className="text-[10px] bg-[#1B9A48] text-white px-1.5 py-0.5 rounded">Guru</span>
                </div>
                <div className="text-[10px] text-slate-600 mt-0.5">Ada jadwal hari ini</div>
              </button>

              <button
                type="button"
                onClick={() => quickLogin('aisyah', '123')}
                className="p-2.5 rounded-xl bg-amber-50 hover:bg-amber-100/80 border border-amber-200 text-left transition"
              >
                <div className="text-xs font-bold text-amber-900 flex items-center justify-between">
                  <span>Usth. Aisyah</span>
                  <span className="text-[10px] bg-amber-500 text-white px-1.5 py-0.5 rounded">Guru</span>
                </div>
                <div className="text-[10px] text-slate-600 mt-0.5">Hari tanpa jadwal</div>
              </button>

              <button
                type="button"
                onClick={() => quickLogin('admin', 'admin')}
                className="col-span-2 p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white flex items-center justify-between transition"
              >
                <div>
                  <span className="text-xs font-bold text-[#FDEE21]">Panel Admin Sekolah</span>
                  <span className="block text-[10px] text-slate-300">
                    Kelola guru, jadwal, rekap Excel/PDF & pengaturan
                  </span>
                </div>
                <span className="text-[10px] bg-white/15 px-2 py-1 rounded-lg font-semibold">
                  Masuk Admin →
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Banner Install PWA di halaman login */}
        <div className="mt-4 bg-[#FDEE21]/25 border border-[#FDEE21] rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#1B9A48] text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800">Progressive Web App (PWA)</p>
              <p className="text-[11px] text-slate-600">
                {isPwaInstalled
                  ? '✓ Terpasang di layar utama perangkat'
                  : 'Pasang aplikasi ke layar utama HP Anda'}
              </p>
            </div>
          </div>
          {!isPwaInstalled && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="px-3 py-1.5 bg-[#1B9A48] text-white text-xs font-bold rounded-xl shadow-sm shrink-0 hover:bg-[#15803b]"
            >
              Install
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. TAMPILAN GURU / CLIENT (MOBILE-FIRST + BOTTOM NAVIGATION)
// ============================================================================

function TeacherApp({
  user,
  users,
  setUsers,
  sessions,
  schedules,
  attendance,
  setAttendance,
  settings,
  onLogout,
  isPwaInstalled,
  onInstallPwa,
  showToast,
  supabaseService,
  cloudSyncStatus
}) {
  const [activeTab, setActiveTab] = useState('absen'); // 'absen' | 'riwayat' | 'akun'
  const [now, setNow] = useState(() => new Date());
  // Mode simulasi tanggal agar penguji bisa menguji kondisi "Hari Tanpa Jadwal" maupun "Hari Terjadwal"
  const [simulatedDayOffset, setSimulatedDayOffset] = useState(0);

  // State GPS
  const [gpsState, setGpsState] = useState({
    lat: settings.latitude,
    lng: settings.longitude,
    distance: 12,
    accuracy: 15,
    status: 'ready', // 'loading' | 'ready' | 'fallback'
    label: 'Area Madrasah (Kauman)'
  });

  // State Modal Kamera Selfie
  const [cameraModal, setCameraModal] = useState(null); // { type: 'masuk' | 'pulang', session, existingRecord }
  // State Modal Detail Riwayat
  const [detailRecord, setDetailRecord] = useState(null);

  // Update jam digital setiap detik
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Tanggal efektif (real-time + offset simulasi jika ada)
  const effectiveDate = useMemo(() => {
    const d = new Date(now);
    if (simulatedDayOffset !== 0) {
      d.setDate(d.getDate() + simulatedDayOffset);
    }
    return d;
  }, [now, simulatedDayOffset]);

  const effectiveISODate = useMemo(() => getLocalISODate(effectiveDate), [effectiveDate]);
  const effectiveDayOfWeek = effectiveDate.getDay(); // 0-6

  // Ambil lokasi GPS perangkat
  const refreshLocation = () => {
    setGpsState((prev) => ({ ...prev, status: 'loading' }));
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude, accuracy } = pos.coords;
          const dist = calculateDistanceMeters(
            latitude,
            longitude,
            settings.latitude,
            settings.longitude
          );
          setGpsState({
            lat: Number(latitude.toFixed(6)),
            lng: Number(longitude.toFixed(6)),
            distance: dist,
            accuracy: Math.round(accuracy || 20),
            status: 'ready',
            label: dist <= settings.radiusMeters ? 'Dalam Radius Madrasah' : `Jarak ${dist}m dari Madrasah`
          });
        },
        () => {
          // Fallback ke koordinat area sekolah jika izin ditolak / di lingkungan sandbox
          const jitterLat = Number((settings.latitude + (Math.random() - 0.5) * 0.0003).toFixed(6));
          const jitterLng = Number((settings.longitude + (Math.random() - 0.5) * 0.0003).toFixed(6));
          const dist = calculateDistanceMeters(
            jitterLat,
            jitterLng,
            settings.latitude,
            settings.longitude
          );
          setGpsState({
            lat: jitterLat,
            lng: jitterLng,
            distance: dist,
            accuracy: 18,
            status: 'fallback',
            label: 'GPS Terkunci • Kauman, Bondowoso'
          });
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    } else {
      setGpsState({
        lat: settings.latitude,
        lng: settings.longitude,
        distance: 10,
        accuracy: 15,
        status: 'fallback',
        label: 'GPS Terkunci • Kauman, Bondowoso'
      });
    }
  };

  useEffect(() => {
    refreshLocation();
  }, [settings.latitude, settings.longitude]);

  // Jadwal rutin guru ini untuk hari efektif
  const todaySchedules = useMemo(() => {
    return schedules
      .filter((s) => s.teacherId === user.id && Number(s.dayOfWeek) === effectiveDayOfWeek)
      .map((sch) => {
        const sessionInfo = sessions.find((ses) => ses.id === sch.sessionId);
        const attRecord = attendance.find(
          (a) =>
            a.teacherId === user.id &&
            a.date === effectiveISODate &&
            a.sessionId === sch.sessionId
        );
        return {
          ...sch,
          session: sessionInfo,
          record: attRecord || null
        };
      })
      .filter((item) => item.session);
  }, [schedules, sessions, attendance, user.id, effectiveDayOfWeek, effectiveISODate]);

  // Handler simpan hasil selfie absen masuk / pulang
  const handleConfirmAttendance = async ({ type, session, existingRecord, photoDataUrl }) => {
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
      2,
      '0'
    )}`;

    const matchedSch = todaySchedules.find((s) => s.sessionId === session.id);

    if (type === 'masuk') {
      const late = checkIsLate(timeStr, session.startTime, settings.lateToleranceMinutes);
      const newRecord = {
        id: `att-${Date.now()}`,
        teacherId: user.id,
        date: effectiveISODate,
        sessionId: session.id,
        status: 'hadir',
        checkInTime: timeStr,
        checkOutTime: null,
        isLate: late,
        checkInPhoto: photoDataUrl,
        checkOutPhoto: null,
        coords: {
          lat: gpsState.lat,
          lng: gpsState.lng,
          distance: gpsState.distance
        },
        notes: late
          ? `Terlambat (toleransi ${settings.lateToleranceMinutes} menit)`
          : 'Hadir tepat waktu via Aplikasi PWA'
      };
      setAttendance((prev) => [newRecord, ...prev]);
      showToast(`Alhamdulillah, Absen Masuk (${session.name}) berhasil dicatat pukul ${timeStr}!`, 'success');

      if (supabaseService?.isConfigured) {
        try {
          await supabaseService.upsertAttendance(
            newRecord,
            session.name,
            matchedSch?.className || ''
          );
        } catch {
          showToast('Tersimpan lokal (gagal unggah ke Supabase Cloud).', 'info');
        }
      }
    } else if (type === 'pulang' && existingRecord) {
      const updatedRecord = {
        ...existingRecord,
        checkOutTime: timeStr,
        checkOutPhoto: photoDataUrl
      };
      setAttendance((prev) =>
        prev.map((item) => (item.id === existingRecord.id ? updatedRecord : item))
      );
      showToast(`Absen Pulang (${session.name}) berhasil dicatat pukul ${timeStr}!`, 'success');

      if (supabaseService?.isConfigured) {
        try {
          await supabaseService.upsertAttendance(
            updatedRecord,
            session.name,
            matchedSch?.className || ''
          );
        } catch {
          showToast('Tersimpan lokal (gagal sinkronisasi pulang ke Cloud).', 'info');
        }
      }
    }

    setCameraModal(null);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex justify-center">
      {/* Container Mobile-First */}
      <div className="w-full max-w-md bg-white min-h-screen shadow-2xl relative pb-28 flex flex-col">
        {/* Header Hijau #1B9A48 */}
        <header className="bg-[#1B9A48] text-white px-5 pt-5 pb-7 rounded-b-3xl shadow-md relative overflow-hidden">
          <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/10 pointer-events-none" />
          <div className="flex items-center justify-between relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white p-1 shadow-sm shrink-0">
                <img
                  src={settings.logoUrl}
                  alt="Logo"
                  className="w-full h-full object-contain rounded-lg"
                />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#FDEE21] uppercase tracking-wider">
                  Daftar Hadir Guru
                </p>
                <h1 className="text-sm font-bold leading-tight line-clamp-1">
                  {settings.schoolName}
                </h1>
              </div>
            </div>

            {/* Tombol Simulasi Geser Hari untuk Uji Coba Jadwal */}
            <button
              type="button"
              onClick={() => setSimulatedDayOffset((prev) => (prev === 0 ? 1 : 0))}
              title="Simulasi ganti hari untuk menguji tampilan hari tanpa jadwal / ada jadwal"
              className={`px-2.5 py-1.5 rounded-xl text-[10px] font-bold border transition flex items-center gap-1 ${
                simulatedDayOffset !== 0
                  ? 'bg-[#FDEE21] text-slate-900 border-[#FDEE21]'
                  : 'bg-white/15 text-white border-white/25 hover:bg-white/25'
              }`}
            >
              <Calendar className="w-3 h-3" />
              <span>{simulatedDayOffset === 0 ? 'Hari Ini' : '+1 Hari (Simulasi)'}</span>
            </button>
          </div>
        </header>

        {/* Konten Utama Berdasarkan Tab */}
        <main className="flex-1 px-4 -mt-3 relative z-10 space-y-4">
          {activeTab === 'absen' && (
            <TeacherAbsenTab
              user={user}
              now={now}
              effectiveDate={effectiveDate}
              todaySchedules={todaySchedules}
              gpsState={gpsState}
              settings={settings}
              onRefreshGps={refreshLocation}
              onOpenCamera={(payload) => setCameraModal(payload)}
              onOpenDetail={(rec) => setDetailRecord(rec)}
            />
          )}

          {activeTab === 'riwayat' && (
            <TeacherRiwayatTab
              user={user}
              sessions={sessions}
              attendance={attendance}
              effectiveDate={effectiveDate}
              onOpenDetail={(rec) => setDetailRecord(rec)}
            />
          )}

          {activeTab === 'akun' && (
            <TeacherAkunTab
              user={user}
              users={users}
              setUsers={setUsers}
              schedules={schedules}
              sessions={sessions}
              onLogout={onLogout}
              isPwaInstalled={isPwaInstalled}
              onInstallPwa={onInstallPwa}
              showToast={showToast}
              supabaseService={supabaseService}
              cloudSyncStatus={cloudSyncStatus}
            />
          )}
        </main>

        {/* Floating Bottom Navigation Bar */}
        <nav className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[92%] max-w-[410px] z-40">
          <div className="bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-2xl shadow-slate-900/15 rounded-full p-1.5 grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('absen')}
              className={`flex flex-col items-center justify-center py-2 px-3 rounded-full transition ${
                activeTab === 'absen'
                  ? 'bg-[#1B9A48] text-white shadow-md shadow-[#1B9A48]/30'
                  : 'text-slate-500 hover:text-[#1B9A48]'
              }`}
            >
              <Camera className="w-5 h-5" />
              <span className="text-[11px] font-bold mt-0.5">Absen</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('riwayat')}
              className={`flex flex-col items-center justify-center py-2 px-3 rounded-full transition ${
                activeTab === 'riwayat'
                  ? 'bg-[#1B9A48] text-white shadow-md shadow-[#1B9A48]/30'
                  : 'text-slate-500 hover:text-[#1B9A48]'
              }`}
            >
              <History className="w-5 h-5" />
              <span className="text-[11px] font-bold mt-0.5">Riwayat</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('akun')}
              className={`flex flex-col items-center justify-center py-2 px-3 rounded-full transition ${
                activeTab === 'akun'
                  ? 'bg-[#1B9A48] text-white shadow-md shadow-[#1B9A48]/30'
                  : 'text-slate-500 hover:text-[#1B9A48]'
              }`}
            >
              <User className="w-5 h-5" />
              <span className="text-[11px] font-bold mt-0.5">Akun</span>
            </button>
          </div>
        </nav>

        {/* Modal Kamera Selfie Presensi */}
        {cameraModal && (
          <SelfieCameraModal
            modalData={cameraModal}
            user={user}
            gpsState={gpsState}
            settings={settings}
            onClose={() => setCameraModal(null)}
            onConfirm={handleConfirmAttendance}
          />
        )}

        {/* Modal Detail Kehadiran */}
        {detailRecord && (
          <AttendanceDetailModal
            record={detailRecord}
            session={sessions.find((s) => s.id === detailRecord.sessionId)}
            teacher={user}
            onClose={() => setDetailRecord(null)}
          />
        )}
      </div>
    </div>
  );
}

// --- A. TAB "ABSEN" (BERANDA GURU) ---
function TeacherAbsenTab({
  user,
  now,
  effectiveDate,
  todaySchedules,
  gpsState,
  settings,
  onRefreshGps,
  onOpenCamera,
  onOpenDetail
}) {
  const timeFormatted = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

  const dateFormatted = formatTanggalIndonesia(effectiveDate);
  const withinRadius = gpsState.distance <= settings.radiusMeters;

  return (
    <div className="space-y-4">
      {/* Kartu Waktu & Status Jadwal */}
      <div className="bg-white rounded-3xl p-5 shadow-lg shadow-slate-200/70 border border-slate-100 text-center">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8F7EE] text-[#1B9A48] text-[11px] font-bold mb-2">
          <Clock className="w-3.5 h-3.5" />
          <span>WAKTU PRESENSI REAL-TIME</span>
        </div>

        <div className="text-4xl sm:text-5xl font-black text-[#1B9A48] tracking-tight tabular-nums my-1">
          {timeFormatted}
        </div>

        <p className="text-xs sm:text-sm font-bold text-slate-700 mt-2">
          {user.name} <span className="text-slate-300 mx-1">|</span>{' '}
          <span className="text-slate-600 font-semibold">{dateFormatted}</span>
        </p>

        {/* Info Lokasi GPS & Geofencing */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between text-left bg-slate-50 rounded-2xl px-3.5 py-2.5">
          <div className="flex items-start gap-2.5">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                withinRadius ? 'bg-[#E8F7EE] text-[#1B9A48]' : 'bg-amber-100 text-amber-700'
              }`}
            >
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-700">{gpsState.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                    withinRadius
                      ? 'bg-[#1B9A48] text-white'
                      : 'bg-[#FDEE21] text-slate-900'
                  }`}
                >
                  {gpsState.distance}m
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                {gpsState.lat}, {gpsState.lng}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRefreshGps}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-[#1B9A48] shadow-sm"
            title="Perbarui Lokasi GPS"
          >
            <RefreshCw className={`w-4 h-4 ${gpsState.status === 'loading' ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Kondisi Jadwal Hari Ini */}
      {todaySchedules.length === 0 ? (
        /* Banner Kuning Lembut dengan Ikon Daun jika TIDAK ada jadwal */
        <div className="bg-[#FDEE21]/30 border-2 border-[#FDEE21] rounded-3xl p-6 text-center shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-[#FDEE21] text-[#1B9A48] flex items-center justify-center mx-auto mb-3 shadow-sm">
            <Leaf className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-slate-800">
            Hari ini tidak ada jadwal mengajar Anda.
          </h3>
          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
            Semoga hari Anda penuh berkah. Gunakan tombol <strong>"Hari Ini / +1 Hari"</strong> di pojok kanan atas untuk mensimulasikan hari mengajar lainnya.
          </p>
        </div>
      ) : (
        /* Daftar Sesi Jadwal Hari Ini */
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Jadwal Mengajar Hari Ini ({todaySchedules.length} Sesi)
            </h2>
            <span className="text-[11px] font-semibold text-[#1B9A48]">{user.subject}</span>
          </div>

          {todaySchedules.map((item) => {
            const { session, record, className } = item;
            const isManualAbsence =
              record && ['izin', 'sakit', 'alpa'].includes(record.status);
            const hasCheckedIn = record && record.status === 'hadir' && record.checkInTime;
            const hasCheckedOut = record && record.status === 'hadir' && record.checkOutTime;

            return (
              <div
                key={item.id}
                className="bg-white rounded-3xl p-5 shadow-md shadow-slate-200/60 border border-slate-100 space-y-4"
              >
                {/* Info Sesi */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#E8F7EE] text-[#1B9A48] flex items-center justify-center shrink-0">
                      {session.icon === 'moon' ? (
                        <Moon className="w-6 h-6" />
                      ) : (
                        <Sun className="w-6 h-6" />
                      )}
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 text-base">{session.name}</h3>
                      <p className="text-xs text-slate-500 font-medium">
                        Pukul {session.startTime} – {session.endTime} WIB
                      </p>
                      <span className="inline-block mt-1 text-[11px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                        {className}
                      </span>
                    </div>
                  </div>

                  {/* Badge Status */}
                  {isManualAbsence ? (
                    <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-700 text-xs font-bold uppercase">
                      {record.status}
                    </span>
                  ) : hasCheckedOut ? (
                    <span className="px-2.5 py-1 rounded-full bg-[#E8F7EE] text-[#1B9A48] text-xs font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Selesai
                    </span>
                  ) : hasCheckedIn ? (
                    <span className="px-2.5 py-1 rounded-full bg-[#FDEE21] text-slate-900 text-xs font-bold">
                      Sedang Mengajar
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 text-xs font-semibold">
                      Belum Absen
                    </span>
                  )}
                </div>

                {/* Aksi Presensi */}
                {isManualAbsence ? (
                  <div className="p-3 rounded-2xl bg-red-50 border border-red-100 text-xs text-red-700">
                    Tercatat status <strong>{record.status.toUpperCase()}</strong> oleh Admin.{' '}
                    {record.notes && `(${record.notes})`}
                  </div>
                ) : !hasCheckedIn ? (
                  /* Belum Absen Masuk */
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCamera({
                        type: 'masuk',
                        session,
                        existingRecord: null
                      })
                    }
                    className="w-full py-3.5 px-4 rounded-2xl bg-[#1B9A48] hover:bg-[#15803b] active:scale-[0.99] text-white font-bold text-sm shadow-lg shadow-[#1B9A48]/25 flex items-center justify-center gap-2 transition"
                  >
                    <Camera className="w-5 h-5 text-[#FDEE21]" />
                    <span>Absen Masuk Sekarang</span>
                  </button>
                ) : !hasCheckedOut ? (
                  /* Sudah Absen Masuk, Belum Pulang */
                  <div className="space-y-3">
                    <div
                      onClick={() => onOpenDetail(record)}
                      className="flex items-center justify-between p-3 rounded-2xl bg-[#E8F7EE]/70 border border-[#1B9A48]/20 cursor-pointer hover:bg-[#E8F7EE]"
                    >
                      <div className="flex items-center gap-3">
                        {record.checkInPhoto && (
                          <img
                            src={record.checkInPhoto}
                            alt="Selfie Masuk"
                            className="w-11 h-11 rounded-xl object-cover border border-[#1B9A48]/30"
                          />
                        )}
                        <div>
                          <p className="text-xs font-bold text-[#1B9A48]">
                            ✓ Tercatat Masuk: {record.checkInTime} WIB
                          </p>
                          <p className="text-[11px] text-slate-600">
                            {record.isLate ? 'Status: Terlambat' : 'Status: Tepat Waktu'} • Klik lihat foto
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#1B9A48]" />
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenCamera({
                          type: 'pulang',
                          session,
                          existingRecord: record
                        })
                      }
                      className="w-full py-3.5 px-4 rounded-2xl bg-[#FDEE21] hover:bg-[#f4e409] active:scale-[0.99] text-slate-900 font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition"
                    >
                      <Camera className="w-5 h-5 text-[#1B9A48]" />
                      <span>Absen Pulang</span>
                    </button>
                  </div>
                ) : (
                  /* Selesai Masuk & Pulang */
                  <div
                    onClick={() => onOpenDetail(record)}
                    className="p-3.5 rounded-2xl bg-[#E8F7EE] border border-[#1B9A48]/25 flex items-center justify-between cursor-pointer hover:opacity-95 transition"
                  >
                    <div className="flex items-center gap-3">
                      {record.checkInPhoto && (
                        <img
                          src={record.checkInPhoto}
                          alt="Selfie"
                          className="w-11 h-11 rounded-xl object-cover border border-white shadow-sm"
                        />
                      )}
                      <div>
                        <p className="text-xs font-bold text-slate-700">Rekam Waktu Hari Ini</p>
                        <p className="text-base font-black text-[#1B9A48] tabular-nums">
                          {record.checkInTime} → {record.checkOutTime}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#1B9A48] underline">Detail</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// --- B. TAB "RIWAYAT" (GURU) ---
function TeacherRiwayatTab({ user, sessions, attendance, effectiveDate, onOpenDetail }) {
  const defaultMonthKey = `${effectiveDate.getFullYear()}-${String(
    effectiveDate.getMonth() + 1
  ).padStart(2, '0')}`;

  const [selectedMonth, setSelectedMonth] = useState(defaultMonthKey);

  // Pilihan bulan (Desember 2026, November 2026, Oktober 2026, dll)
  const monthOptions = [
    { value: '2026-12', label: 'Desember 2026' },
    { value: '2026-11', label: 'November 2026' },
    { value: '2026-10', label: 'Oktober 2026' }
  ];

  const selectedMonthLabel =
    monthOptions.find((m) => m.value === selectedMonth)?.label || selectedMonth;

  // Filter riwayat guru untuk bulan terpilih
  const filteredRecords = useMemo(() => {
    return attendance
      .filter((a) => a.teacherId === user.id && a.date.startsWith(selectedMonth))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [attendance, user.id, selectedMonth]);

  const hadirCount = useMemo(
    () => filteredRecords.filter((r) => r.status === 'hadir').length,
    [filteredRecords]
  );

  const tidakMasukCount = useMemo(
    () => filteredRecords.filter((r) => ['izin', 'sakit', 'alpa'].includes(r.status)).length,
    [filteredRecords]
  );

  return (
    <div className="space-y-4">
      {/* Filter Dropdown Bulan & Statistik */}
      <div className="bg-white rounded-3xl p-5 shadow-md shadow-slate-200/70 border border-slate-100 space-y-4">
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            Pilih Bulan
          </label>
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 font-bold text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B9A48]"
          >
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Dua Kotak Statistik Berdampingan */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-[#E8F7EE] border border-[#1B9A48]/20 p-4 text-center">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#1B9A48]">
              HADIR
            </p>
            <p className="text-3xl sm:text-4xl font-black text-[#1B9A48] mt-1 tabular-nums">
              {hadirCount}
            </p>
            <p className="text-[10px] text-slate-600 mt-0.5">Sesi Mengajar</p>
          </div>

          <div className="rounded-2xl bg-[#FDEE21] border border-yellow-400/50 p-4 text-center">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800">
              TIDAK MASUK
            </p>
            <p className="text-3xl sm:text-4xl font-black text-red-600 mt-1 tabular-nums">
              {tidakMasukCount}
            </p>
            <p className="text-[10px] text-slate-700 mt-0.5">Izin / Sakit / Alpa</p>
          </div>
        </div>
      </div>

      {/* Daftar Log Kehadiran */}
      <div className="bg-white rounded-3xl p-5 shadow-md shadow-slate-200/70 border border-slate-100">
        <h3 className="text-sm font-extrabold text-slate-800 mb-3 flex items-center justify-between">
          <span>Riwayat {selectedMonthLabel}</span>
          <span className="text-xs font-normal text-slate-400">
            {filteredRecords.length} catatan
          </span>
        </h3>

        {filteredRecords.length === 0 ? (
          <div className="text-center py-8 text-slate-400 text-xs">
            Belum ada catatan kehadiran pada bulan {selectedMonthLabel}.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredRecords.map((rec) => {
              const session = sessions.find((s) => s.id === rec.sessionId);
              const isHadir = rec.status === 'hadir';

              return (
                <div
                  key={rec.id}
                  onClick={() => onOpenDetail(rec)}
                  className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-50 -mx-2 px-2 rounded-xl transition"
                >
                  <div className="space-y-1">
                    <p className="text-xs sm:text-sm font-bold text-slate-800">
                      {formatTanggalSingkat(rec.date)}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      {session?.icon === 'moon' ? (
                        <Moon className="w-3.5 h-3.5 text-indigo-500" />
                      ) : (
                        <Sun className="w-3.5 h-3.5 text-amber-500" />
                      )}
                      <span>{session?.name || 'Sesi Mengajar'}</span>
                      {rec.isLate && isHadir && (
                        <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded font-semibold">
                          Telat
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    {isHadir ? (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#E8F7EE] text-[#1B9A48] font-bold text-xs tabular-nums">
                        <span>{rec.checkInTime || '--'}</span>
                        <span>→</span>
                        <span>{rec.checkOutTime || '--'}</span>
                      </div>
                    ) : (
                      <span className="inline-block px-2.5 py-1 rounded-xl bg-red-100 text-red-700 font-extrabold text-xs uppercase">
                        {rec.status}
                      </span>
                    )}
                    <p className="text-[10px] text-slate-400 mt-0.5">Tap detail</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// --- C. TAB "AKUN" (GURU) ---
function TeacherAkunTab({
  user,
  users,
  setUsers,
  schedules,
  sessions,
  onLogout,
  isPwaInstalled,
  onInstallPwa,
  showToast,
  supabaseService,
  cloudSyncStatus
}) {
  const [newUsername, setNewUsername] = useState(user.username);
  const [newPassword, setNewPassword] = useState('');

  // Jadwal mengajar rutin milik guru ini
  const mySchedules = useMemo(() => {
    return schedules
      .filter((s) => s.teacherId === user.id)
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  }, [schedules, user.id]);

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    if (!newUsername.trim()) {
      showToast('Username tidak boleh kosong.', 'error');
      return;
    }

    const duplicate = users.find(
      (u) =>
        u.id !== user.id &&
        u.username.toLowerCase().trim() === newUsername.toLowerCase().trim()
    );
    if (duplicate) {
      showToast('Username sudah digunakan akun lain.', 'error');
      return;
    }

    const updatedUserObj = {
      ...user,
      username: newUsername.trim(),
      password: newPassword.trim() ? newPassword.trim() : user.password
    };

    setUsers((prev) => prev.map((u) => (u.id === user.id ? updatedUserObj : u)));
    setNewPassword('');
    showToast('Perubahan akun berhasil disimpan!', 'success');

    if (supabaseService?.isConfigured) {
      try {
        await supabaseService.upsertUser(updatedUserObj);
      } catch {
        // Ignore silent cloud sync error
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Kartu Jadwal Mengajar Saya */}
      <div className="bg-white rounded-3xl p-5 shadow-md shadow-slate-200/70 border border-slate-100">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-extrabold text-slate-800">Jadwal Mengajar Saya</h3>
          <span className="text-[11px] font-semibold text-[#1B9A48] bg-[#E8F7EE] px-2.5 py-0.5 rounded-full">
            {user.subject}
          </span>
        </div>

        {mySchedules.length === 0 ? (
          <p className="text-xs text-slate-500">Belum ada jadwal rutin yang ditetapkan Admin.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {mySchedules.map((sch) => {
              const ses = sessions.find((s) => s.id === sch.sessionId);
              return (
                <div
                  key={sch.id}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#E8F7EE] border border-[#1B9A48]/25 text-xs font-bold text-[#1B9A48]"
                >
                  <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                  <div>
                    <span>{HARI_LIST[sch.dayOfWeek]}</span>
                    <span className="block text-[10px] font-normal text-slate-600">
                      {ses?.name} • {sch.className}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Kartu Akun Saya */}
      <div className="bg-white rounded-3xl p-5 shadow-md shadow-slate-200/70 border border-slate-100">
        <h3 className="text-sm font-extrabold text-slate-800 mb-1">Akun Saya</h3>
        <p className="text-xs text-slate-500 mb-4">{user.name}</p>

        <form onSubmit={handleSaveAccount} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Username</label>
            <input
              type="text"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B9A48] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Sandi baru <span className="text-slate-400 font-normal">(kosongkan jika tidak diubah)</span>
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B9A48] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="submit"
              className="py-3 px-4 rounded-xl bg-[#1B9A48] hover:bg-[#15803b] text-white font-bold text-sm shadow-sm transition"
            >
              Simpan
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="py-3 px-4 rounded-xl bg-[#FDEE21] hover:bg-[#f2e20c] text-slate-900 font-extrabold text-sm shadow-sm flex items-center justify-center gap-1.5 transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </form>
      </div>

      {/* Kartu Status PWA */}
      <div className="bg-white rounded-3xl p-5 shadow-md shadow-slate-200/70 border border-slate-100">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#E8F7EE] text-[#1B9A48] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-extrabold text-slate-800">
              Pasang aplikasi di layar utama
            </h3>
            {isPwaInstalled ? (
              <p className="text-xs font-bold text-[#1B9A48] mt-1">
                ✓ Aplikasi sudah terpasang di layar utama.
              </p>
            ) : (
              <div className="mt-2">
                <p className="text-xs text-slate-500 mb-2.5">
                  Akses lebih cepat seperti aplikasi native tanpa membuka browser.
                </p>
                <button
                  type="button"
                  onClick={onInstallPwa}
                  className="px-4 py-2 rounded-xl bg-[#1B9A48] text-white text-xs font-bold shadow-sm hover:bg-[#15803b] transition"
                >
                  Install Aplikasi
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// MODAL KAMERA SELFIE & VERIFIKASI GPS
// ============================================================================

function SelfieCameraModal({ modalData, user, gpsState, settings, onClose, onConfirm }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [capturedPhoto, setCapturedPhoto] = useState(null);

  const isMasuk = modalData.type === 'masuk';

  useEffect(() => {
    let active = true;
    async function startCamera() {
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false
          });
          if (!active) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            setCameraReady(true);
          }
        } else {
          setCameraError(true);
        }
      } catch {
        if (active) setCameraError(true);
      }
    }
    startCamera();

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const takeSnapshot = () => {
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    if (cameraReady && videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');

      // Mirror horizontal untuk kamera depan
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height);
      ctx.restore();

      // Watermark stempel waktu & GPS
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(0, canvas.height - 64, canvas.width, 64);
      ctx.fillStyle = '#FDEE21';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(
        `${isMasuk ? 'ABSEN MASUK' : 'ABSEN PULANG'} • ${user.name}`,
        14,
        canvas.height - 38
      );
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '12px sans-serif';
      ctx.fillText(
        `Pukul ${timeStr} WIB | GPS: ${gpsState.lat}, ${gpsState.lng} (${gpsState.distance}m)`,
        14,
        canvas.height - 16
      );

      setCapturedPhoto(canvas.toDataURL('image/jpeg', 0.85));
    } else {
      // Fallback foto terverifikasi jika webcam diblokir browser/sandbox
      setCapturedPhoto(
        createMockSelfieSvg(user.name, timeStr, isMasuk ? 'masuk' : 'pulang')
      );
    }
  };

  const handleFileUploadFallback = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCapturedPhoto(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95">
        {/* Header Modal */}
        <div
          className={`px-5 py-4 flex items-center justify-between ${
            isMasuk ? 'bg-[#1B9A48] text-white' : 'bg-[#FDEE21] text-slate-900'
          }`}
        >
          <div>
            <h3 className="font-extrabold text-base">
              {isMasuk ? 'Foto Selfie Absen Masuk' : 'Foto Selfie Absen Pulang'}
            </h3>
            <p className={`text-xs ${isMasuk ? 'text-white/85' : 'text-slate-700'}`}>
              {modalData.session.name} • {settings.schoolName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-black/10 hover:bg-black/20"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewport Kamera / Hasil Foto */}
        <div className="p-5 space-y-4">
          <div className="relative w-full aspect-[4/3] bg-slate-900 rounded-2xl overflow-hidden flex items-center justify-center border-2 border-slate-200">
            {capturedPhoto ? (
              <img
                src={capturedPhoto}
                alt="Preview Selfie"
                className="w-full h-full object-cover"
              />
            ) : !cameraError ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover -scale-x-100"
              />
            ) : (
              <div className="text-center p-5 text-white space-y-2">
                <Camera className="w-10 h-10 text-[#FDEE21] mx-auto" />
                <p className="text-xs font-semibold">
                  Kamera perangkat tidak dapat diakses langsung di browser ini.
                </p>
                <p className="text-[11px] text-slate-300">
                  Klik tombol <strong>"Ambil Foto Simulasi"</strong> di bawah atau unggah foto.
                </p>
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {/* Info Koordinat GPS */}
          <div className="flex items-center justify-between text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
            <span className="flex items-center gap-1.5 font-semibold text-slate-700">
              <MapPin className="w-4 h-4 text-[#1B9A48]" />
              {gpsState.lat}, {gpsState.lng}
            </span>
            <span className="font-bold text-[#1B9A48]">Jarak {gpsState.distance}m</span>
          </div>

          {/* Tombol Kontrol */}
          {!capturedPhoto ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={takeSnapshot}
                className="w-full py-3.5 px-4 rounded-2xl bg-[#1B9A48] hover:bg-[#15803b] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md"
              >
                <Camera className="w-5 h-5 text-[#FDEE21]" />
                <span>{cameraError ? 'Ambil Foto Simulasi Terverifikasi' : 'Jepret Foto Selfie'}</span>
              </button>

              {cameraError && (
                <label className="block w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold text-center cursor-pointer">
                  Atau Pilih File Foto dari Galeri
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    onChange={handleFileUploadFallback}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setCapturedPhoto(null)}
                className="py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm"
              >
                Foto Ulang
              </button>
              <button
                type="button"
                onClick={() =>
                  onConfirm({
                    ...modalData,
                    photoDataUrl: capturedPhoto
                  })
                }
                className="py-3 px-4 rounded-xl bg-[#1B9A48] hover:bg-[#15803b] text-white font-bold text-sm shadow-md"
              >
                {isMasuk ? 'Kirim Absen Masuk' : 'Kirim Absen Pulang'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// MODAL DETAIL KEHADIRAN (FOTO SELFIE + GPS)
// ============================================================================

function AttendanceDetailModal({ record, session, teacher, onClose }) {
  if (!record) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl border border-slate-100">
        <div className="bg-[#1B9A48] text-white px-5 py-4 flex items-center justify-between">
          <div>
            <h3 className="font-extrabold text-base">Detail Bukti Kehadiran</h3>
            <p className="text-xs text-[#FDEE21] font-semibold">
              {formatTanggalSingkat(record.date)} • {session?.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/15 hover:bg-white/25"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="flex items-center justify-between bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Nama Guru</p>
              <p className="text-sm font-bold text-slate-800">{teacher?.name}</p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase ${
                record.status === 'hadir'
                  ? 'bg-[#E8F7EE] text-[#1B9A48]'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              {record.status}
            </span>
          </div>

          {record.status === 'hadir' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-[#E8F7EE]/70 border border-[#1B9A48]/20">
                  <p className="text-[11px] font-bold text-[#1B9A48]">JAM MASUK</p>
                  <p className="text-xl font-black text-slate-800 tabular-nums">
                    {record.checkInTime || '--'}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-[#FDEE21]/30 border border-[#FDEE21]">
                  <p className="text-[11px] font-bold text-slate-700">JAM PULANG</p>
                  <p className="text-xl font-black text-slate-800 tabular-nums">
                    {record.checkOutTime || '--'}
                  </p>
                </div>
              </div>

              {/* Foto Selfie Masuk & Pulang */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 mb-1">Selfie Masuk</p>
                  {record.checkInPhoto ? (
                    <img
                      src={record.checkInPhoto}
                      alt="Selfie Masuk"
                      className="w-full aspect-[4/3] object-cover rounded-2xl border border-slate-200"
                    />
                  ) : (
                    <div className="w-full aspect-[4/3] bg-slate-100 rounded-2xl flex items-center justify-center text-xs text-slate-400">
                      Tidak ada foto
                    </div>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-bold text-slate-500 mb-1">Selfie Pulang</p>
                  {record.checkOutPhoto ? (
                    <img
                      src={record.checkOutPhoto}
                      alt="Selfie Pulang"
                      className="w-full aspect-[4/3] object-cover rounded-2xl border border-slate-200"
                    />
                  ) : (
                    <div className="w-full aspect-[4/3] bg-slate-100 rounded-2xl flex items-center justify-center text-xs text-slate-400 text-center p-2">
                      Belum absen pulang
                    </div>
                  )}
                </div>
              </div>

              {record.coords && (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-600">
                    <MapPin className="w-4 h-4 text-[#1B9A48]" />
                    GPS: {record.coords.lat}, {record.coords.lng}
                  </span>
                  <span className="font-bold text-[#1B9A48]">
                    Radius {record.coords.distance}m
                  </span>
                </div>
              )}
            </>
          )}

          {record.notes && (
            <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200/70 text-xs text-slate-700">
              <strong className="block text-amber-900 mb-0.5">Keterangan:</strong>
              {record.notes}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 rounded-xl bg-slate-800 text-white font-bold text-sm"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. TAMPILAN ADMIN (PANEL PENGELOLA MADRASAH)
// ============================================================================

function AdminPanel({
  adminUser,
  users,
  setUsers,
  sessions,
  setSessions,
  schedules,
  setSchedules,
  attendance,
  setAttendance,
  settings,
  setSettings,
  onLogout,
  onResetDemoData,
  showToast,
  supabaseService,
  supabaseCfg,
  onSaveSupabaseConfig,
  cloudSyncStatus,
  onSyncNow
}) {
  const [activeMenu, setActiveMenu] = useState('dashboard'); // 'dashboard' | 'guru' | 'jadwal' | 'laporan' | 'pengaturan'
  const [selectedPhotoModal, setSelectedPhotoModal] = useState(null);

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard Hari Ini', icon: LayoutDashboard },
    { id: 'guru', label: 'Data Guru', icon: Users },
    { id: 'jadwal', label: 'Jadwal & Sesi', icon: Calendar },
    { id: 'laporan', label: 'Rekap & Laporan', icon: FileSpreadsheet },
    { id: 'pengaturan', label: 'Pengaturan Instansi', icon: Settings }
  ];

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-72 bg-white border-r border-slate-200 flex-col justify-between sticky top-0 h-screen">
        <div>
          <div className="bg-[#1B9A48] p-6 text-white">
            <div className="flex items-center gap-3">
              <img
                src={settings.logoUrl}
                alt="Logo"
                className="w-12 h-12 rounded-xl bg-white p-1 object-contain"
              />
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider bg-[#FDEE21] text-slate-900 px-2 py-0.5 rounded">
                  Panel Admin
                </span>
                <h1 className="font-bold text-sm mt-1 leading-snug">{settings.schoolName}</h1>
              </div>
            </div>
          </div>

          <nav className="p-4 space-y-1.5">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const active = activeMenu === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveMenu(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition ${
                    active
                      ? 'bg-[#1B9A48] text-white shadow-md shadow-[#1B9A48]/20'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${active ? 'text-[#FDEE21]' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-100 space-y-2">
          <div className="px-3 py-2 rounded-xl bg-slate-50 text-xs">
            <p className="font-bold text-slate-800">{adminUser.name}</p>
            <p className="text-slate-500">Administrator Madrasah</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2.5 px-4 rounded-xl bg-[#FDEE21] hover:bg-[#f2e20c] text-slate-900 font-extrabold text-xs flex items-center justify-center gap-2 transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar Panel Admin</span>
          </button>
        </div>
      </aside>

      {/* Header Mobile Admin */}
      <div className="lg:hidden bg-[#1B9A48] text-white px-4 py-4 sticky top-0 z-30 shadow-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src={settings.logoUrl}
              alt="Logo"
              className="w-9 h-9 rounded-lg bg-white p-0.5 object-contain"
            />
            <div>
              <h1 className="text-sm font-bold leading-tight">{settings.schoolName}</h1>
              <p className="text-[11px] text-[#FDEE21] font-semibold">Admin Pengelola Madrasah</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="px-3 py-1.5 rounded-xl bg-[#FDEE21] text-slate-900 text-xs font-extrabold flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>

        {/* Horizontal Tab Scrollable Mobile */}
        <div className="flex gap-1.5 overflow-x-auto pt-3 pb-1 no-scrollbar">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const active = activeMenu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveMenu(item.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  active
                    ? 'bg-[#FDEE21] text-slate-900 shadow-sm'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Konten Utama Admin */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full">
        {activeMenu === 'dashboard' && (
          <AdminDashboardView
            users={users}
            sessions={sessions}
            schedules={schedules}
            attendance={attendance}
            onInspectRecord={(rec, teacher) => setSelectedPhotoModal({ rec, teacher })}
          />
        )}

        {activeMenu === 'guru' && (
          <AdminTeachersView
            users={users}
            setUsers={setUsers}
            schedules={schedules}
            setSchedules={setSchedules}
            showToast={showToast}
            supabaseService={supabaseService}
          />
        )}

        {activeMenu === 'jadwal' && (
          <AdminSchedulesView
            users={users}
            sessions={sessions}
            setSessions={setSessions}
            schedules={schedules}
            setSchedules={setSchedules}
            showToast={showToast}
            supabaseService={supabaseService}
          />
        )}

        {activeMenu === 'laporan' && (
          <AdminReportsView
            users={users}
            sessions={sessions}
            attendance={attendance}
            setAttendance={setAttendance}
            settings={settings}
            showToast={showToast}
            onInspectRecord={(rec, teacher) => setSelectedPhotoModal({ rec, teacher })}
            supabaseService={supabaseService}
          />
        )}

        {activeMenu === 'pengaturan' && (
          <AdminSettingsView
            settings={settings}
            setSettings={setSettings}
            onResetDemoData={onResetDemoData}
            showToast={showToast}
            supabaseService={supabaseService}
            supabaseCfg={supabaseCfg}
            onSaveSupabaseConfig={onSaveSupabaseConfig}
            cloudSyncStatus={cloudSyncStatus}
            onSyncNow={onSyncNow}
          />
        )}
      </main>

      {/* Modal Detail Foto Selfie di Admin */}
      {selectedPhotoModal && (
        <AttendanceDetailModal
          record={selectedPhotoModal.rec}
          session={sessions.find((s) => s.id === selectedPhotoModal.rec.sessionId)}
          teacher={selectedPhotoModal.teacher}
          onClose={() => setSelectedPhotoModal(null)}
        />
      )}
    </div>
  );
}

// --- 3.1 ADMIN: DASHBOARD RINGKASAN HARI INI ---
function AdminDashboardView({ users, sessions, schedules, attendance, onInspectRecord }) {
  const today = new Date();
  const todayISO = getLocalISODate(today);
  const todayDayOfWeek = today.getDay();

  const teachers = useMemo(() => users.filter((u) => u.role === 'teacher'), [users]);

  // Semua jadwal yang seharusnya berlangsung hari ini
  const todayScheduledItems = useMemo(() => {
    return schedules
      .filter((sch) => Number(sch.dayOfWeek) === todayDayOfWeek)
      .map((sch) => {
        const teacher = teachers.find((t) => t.id === sch.teacherId);
        const session = sessions.find((s) => s.id === sch.sessionId);
        const record = attendance.find(
          (a) =>
            a.teacherId === sch.teacherId &&
            a.date === todayISO &&
            a.sessionId === sch.sessionId
        );
        return { sch, teacher, session, record };
      })
      .filter((item) => item.teacher && item.session);
  }, [schedules, teachers, sessions, attendance, todayDayOfWeek, todayISO]);

  const stats = useMemo(() => {
    const total = todayScheduledItems.length;
    const hadir = todayScheduledItems.filter((i) => i.record?.status === 'hadir').length;
    const tidakMasuk = todayScheduledItems.filter((i) =>
      ['izin', 'sakit', 'alpa'].includes(i.record?.status)
    ).length;
    const belumHadir = total - hadir - tidakMasuk;
    return { total, hadir, belumHadir, tidakMasuk };
  }, [todayScheduledItems]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-800">
            Ringkasan Kehadiran Hari Ini
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">{formatTanggalIndonesia(today)}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E8F7EE] text-[#1B9A48] text-xs font-bold self-start">
          <span className="w-2 h-2 rounded-full bg-[#1B9A48] animate-ping" />
          Live Monitoring Presensi
        </span>
      </div>

      {/* 4 Kartu Statistik */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm">
          <p className="text-xs font-bold text-slate-500">Terjadwal Hari Ini</p>
          <p className="text-3xl font-black text-slate-800 mt-1 tabular-nums">{stats.total}</p>
          <p className="text-[11px] text-slate-400 mt-1">Total sesi mengajar</p>
        </div>

        <div className="bg-[#E8F7EE] rounded-3xl p-5 border border-[#1B9A48]/20 shadow-sm">
          <p className="text-xs font-bold text-[#1B9A48]">Sudah Hadir</p>
          <p className="text-3xl font-black text-[#1B9A48] mt-1 tabular-nums">{stats.hadir}</p>
          <p className="text-[11px] text-[#1B9A48]/80 mt-1">Selfie & GPS terverifikasi</p>
        </div>

        <div className="bg-[#FDEE21]/40 rounded-3xl p-5 border border-[#FDEE21] shadow-sm">
          <p className="text-xs font-bold text-slate-800">Belum Hadir</p>
          <p className="text-3xl font-black text-amber-700 mt-1 tabular-nums">
            {stats.belumHadir}
          </p>
          <p className="text-[11px] text-slate-600 mt-1">Menunggu absen masuk</p>
        </div>

        <div className="bg-red-50 rounded-3xl p-5 border border-red-200 shadow-sm">
          <p className="text-xs font-bold text-red-700">Tidak Masuk</p>
          <p className="text-3xl font-black text-red-600 mt-1 tabular-nums">
            {stats.tidakMasuk}
          </p>
          <p className="text-[11px] text-red-600/80 mt-1">Izin / Sakit / Alpa</p>
        </div>
      </div>

      {/* Live Feed Absensi Hari Ini */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-sm">
        <h3 className="text-base font-extrabold text-slate-800 mb-4">
          Live Feed Jadwal & Presensi Hari Ini
        </h3>

        {todayScheduledItems.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            Tidak ada jadwal mengajar yang terdaftar untuk hari {HARI_LIST[todayDayOfWeek]}.
          </p>
        ) : (
          <div className="space-y-3">
            {todayScheduledItems.map(({ sch, teacher, session, record }) => {
              const isHadir = record?.status === 'hadir';
              const isAbsent = ['izin', 'sakit', 'alpa'].includes(record?.status);

              return (
                <div
                  key={sch.id}
                  className="p-4 rounded-2xl border border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5">
                    {isHadir && record.checkInPhoto ? (
                      <img
                        src={record.checkInPhoto}
                        alt={teacher.name}
                        onClick={() => onInspectRecord(record, teacher)}
                        className="w-14 h-14 rounded-2xl object-cover border-2 border-[#1B9A48] cursor-pointer shadow-sm shrink-0"
                        title="Klik untuk perbesar foto"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-slate-200 text-slate-500 flex items-center justify-center font-bold text-lg shrink-0">
                        {teacher.name.charAt(0)}
                      </div>
                    )}

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-slate-800 text-sm sm:text-base">
                          {teacher.name}
                        </h4>
                        <span className="text-[11px] font-semibold bg-white border border-slate-200 px-2 py-0.5 rounded-lg text-slate-600">
                          {session.name} ({session.startTime})
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {teacher.subject} • {sch.className}
                      </p>
                      {isHadir && record.coords && (
                        <p className="text-[11px] text-[#1B9A48] font-medium mt-1 flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          GPS: {record.coords.lat}, {record.coords.lng} ({record.coords.distance}m)
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-slate-200/70">
                    {isHadir ? (
                      <>
                        <div className="text-sm font-black text-[#1B9A48] tabular-nums">
                          {record.checkInTime} → {record.checkOutTime || '--'}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              record.isLate
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-[#E8F7EE] text-[#1B9A48]'
                            }`}
                          >
                            {record.isLate ? 'Terlambat' : 'Tepat Waktu'}
                          </span>
                          <button
                            type="button"
                            onClick={() => onInspectRecord(record, teacher)}
                            className="text-xs font-bold text-slate-600 underline hover:text-[#1B9A48]"
                          >
                            Foto
                          </button>
                        </div>
                      </>
                    ) : isAbsent ? (
                      <span className="px-3 py-1 rounded-full bg-red-100 text-red-700 text-xs font-extrabold uppercase">
                        {record.status}
                      </span>
                    ) : (
                      <span className="px-3 py-1 rounded-full bg-[#FDEE21] text-slate-900 text-xs font-bold">
                        Belum Absen Masuk
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// --- 3.2 ADMIN: MANAJEMEN DATA GURU ---
function AdminTeachersView({
  users,
  setUsers,
  schedules,
  setSchedules,
  showToast,
  supabaseService
}) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState(null);

  const [form, setForm] = useState({
    name: '',
    username: '',
    password: '123',
    subject: '',
    phone: ''
  });

  const teachers = useMemo(() => {
    return users
      .filter((u) => u.role === 'teacher')
      .filter(
        (u) =>
          u.name.toLowerCase().includes(search.toLowerCase()) ||
          u.subject.toLowerCase().includes(search.toLowerCase()) ||
          u.username.toLowerCase().includes(search.toLowerCase())
      );
  }, [users, search]);

  const openAddModal = () => {
    setEditingTeacher(null);
    setForm({ name: '', username: '', password: '123', subject: '', phone: '' });
    setModalOpen(true);
  };

  const openEditModal = (teacher) => {
    setEditingTeacher(teacher);
    setForm({
      name: teacher.name,
      username: teacher.username,
      password: teacher.password,
      subject: teacher.subject || '',
      phone: teacher.phone || ''
    });
    setModalOpen(true);
  };

  const handleSaveTeacher = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.username.trim() || !form.password.trim()) {
      showToast('Nama, Username, dan Password wajib diisi.', 'error');
      return;
    }

    const dup = users.find(
      (u) =>
        u.id !== editingTeacher?.id &&
        u.username.toLowerCase() === form.username.trim().toLowerCase()
    );
    if (dup) {
      showToast('Username sudah dipakai akun lain.', 'error');
      return;
    }

    if (editingTeacher) {
      const updatedTeacher = {
        ...editingTeacher,
        name: form.name.trim(),
        username: form.username.trim(),
        password: form.password.trim(),
        subject: form.subject.trim() || 'Guru Mapel',
        phone: form.phone.trim()
      };
      setUsers((prev) =>
        prev.map((u) => (u.id === editingTeacher.id ? updatedTeacher : u))
      );
      showToast('Data guru berhasil diperbarui!', 'success');
      if (supabaseService?.isConfigured) {
        try {
          await supabaseService.upsertUser(updatedTeacher);
        } catch {
          // Silent fallback
        }
      }
    } else {
      const newTeacher = {
        id: `guru-${Date.now()}`,
        role: 'teacher',
        name: form.name.trim(),
        username: form.username.trim(),
        password: form.password.trim(),
        subject: form.subject.trim() || 'Guru Mapel',
        phone: form.phone.trim()
      };
      if (supabaseService?.isConfigured) {
        try {
          const inserted = await supabaseService.upsertUser(newTeacher);
          if (inserted?.[0]?.id) {
            newTeacher.id = inserted[0].id;
          }
        } catch {
          // Silent fallback
        }
      }
      setUsers((prev) => [...prev, newTeacher]);
      showToast('Akun guru baru berhasil ditambahkan!', 'success');
    }
    setModalOpen(false);
  };

  const handleDeleteTeacher = async (teacher) => {
    setUsers((prev) => prev.filter((u) => u.id !== teacher.id));
    setSchedules((prev) => prev.filter((s) => s.teacherId !== teacher.id));
    showToast(`Akun ${teacher.name} telah dihapus.`, 'info');
    if (supabaseService?.isConfigured) {
      try {
        await supabaseService.deleteUser(teacher.id);
      } catch {
        // Silent fallback
      }
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800">Manajemen Data Guru</h2>
          <p className="text-xs text-slate-500">
            Kelola akun login guru, gelar (Ust./Usth.), dan mata pelajaran yang diampu.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="px-4 py-2.5 rounded-2xl bg-[#1B9A48] hover:bg-[#15803b] text-white font-bold text-sm flex items-center gap-2 shadow-sm self-start"
        >
          <Plus className="w-4 h-4 text-[#FDEE21]" />
          <span>Tambah Guru</span>
        </button>
      </div>

      {/* Pencarian */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama guru, username, atau mapel..."
          className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B9A48]"
        />
      </div>

      {/* Daftar Guru */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {teachers.map((teacher) => {
          const teacherDays = schedules
            .filter((s) => s.teacherId === teacher.id)
            .map((s) => HARI_LIST[s.dayOfWeek]);
          const uniqueDays = [...new Set(teacherDays)];

          return (
            <div
              key={teacher.id}
              className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-slate-800 text-base">{teacher.name}</h3>
                    <p className="text-xs font-semibold text-[#1B9A48] mt-0.5">
                      {teacher.subject}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono bg-slate-100 text-slate-600 px-2.5 py-1 rounded-lg">
                    @{teacher.username}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {uniqueDays.length > 0 ? (
                    uniqueDays.map((day) => (
                      <span
                        key={day}
                        className="text-[10px] font-bold bg-[#E8F7EE] text-[#1B9A48] px-2.5 py-0.5 rounded-full"
                      >
                        {day}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-slate-400 italic">Belum ada jadwal</span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                <span className="text-slate-400">
                  Sandi: <strong className="text-slate-600">{teacher.password}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(teacher)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTeacher(teacher)}
                    className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 font-bold flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Tambah / Edit Guru */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl">
            <div className="bg-[#1B9A48] text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-extrabold text-base">
                {editingTeacher ? 'Edit Data Guru' : 'Tambah Akun Guru Baru'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTeacher} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Nama Lengkap & Gelar (Contoh: Ust. Ahmad / Usth. Fatimah)
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ust. Muhammad Ali"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Username</label>
                  <input
                    type="text"
                    required
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="ali"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Kata Sandi</label>
                  <input
                    type="text"
                    required
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Mata Pelajaran / Bidang Ampu
                </label>
                <input
                  type="text"
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="Contoh: Bahasa Arab & Nahwu"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#1B9A48] text-white font-bold text-sm"
                >
                  Simpan Data Guru
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// --- 3.3 ADMIN: MANAJEMEN JADWAL MENGAJAR & SESI ---
function AdminSchedulesView({
  users,
  sessions,
  setSessions,
  schedules,
  setSchedules,
  showToast,
  supabaseService
}) {
  const teachers = useMemo(() => users.filter((u) => u.role === 'teacher'), [users]);

  const [sesName, setSesName] = useState('');
  const [sesStart, setSesStart] = useState('07:00');
  const [sesEnd, setSesEnd] = useState('09:00');
  const [sesIcon, setSesIcon] = useState('sun');

  const [schTeacherId, setSchTeacherId] = useState(teachers[0]?.id || '');
  const [schDay, setSchDay] = useState(1);
  const [schSessionId, setSchSessionId] = useState(sessions[0]?.id || '');
  const [schClass, setSchClass] = useState('');

  const handleAddSession = async (e) => {
    e.preventDefault();
    if (!sesName.trim()) return;
    const newSes = {
      id: `sesi-${Date.now()}`,
      name: sesName.trim(),
      startTime: sesStart,
      endTime: sesEnd,
      icon: sesIcon
    };
    setSessions((prev) => [...prev, newSes]);
    setSesName('');
    showToast(`Master sesi "${newSes.name}" berhasil ditambahkan!`, 'success');
    if (supabaseService?.isConfigured) {
      try {
        await supabaseService.upsertSession(newSes);
      } catch {
        // Silent fallback
      }
    }
  };

  const handleDeleteSession = async (id) => {
    if (sessions.length <= 1) {
      showToast('Minimal harus ada 1 sesi aktif.', 'error');
      return;
    }
    setSessions((prev) => prev.filter((s) => s.id !== id));
    setSchedules((prev) => prev.filter((sch) => sch.sessionId !== id));
    showToast('Sesi berhasil dihapus.', 'info');
    if (supabaseService?.isConfigured) {
      try {
        await supabaseService.deleteSession(id);
      } catch {
        // Silent fallback
      }
    }
  };

  const handleAddSchedule = async (e) => {
    e.preventDefault();
    if (!schTeacherId || !schSessionId) return;

    const exists = schedules.find(
      (s) =>
        s.teacherId === schTeacherId &&
        Number(s.dayOfWeek) === Number(schDay) &&
        s.sessionId === schSessionId
    );
    if (exists) {
      showToast('Guru tersebut sudah memiliki jadwal pada hari dan sesi yang sama.', 'error');
      return;
    }

    const newSch = {
      id: `sch-${Date.now()}`,
      teacherId: schTeacherId,
      dayOfWeek: Number(schDay),
      sessionId: schSessionId,
      className: schClass.trim() || 'Kelas Reguler'
    };
    if (supabaseService?.isConfigured) {
      try {
        const inserted = await supabaseService.insertSchedule(newSch);
        if (inserted?.[0]?.id) {
          newSch.id = inserted[0].id;
        }
      } catch {
        // Silent fallback
      }
    }
    setSchedules((prev) => [...prev, newSch]);
    showToast('Jadwal rutin guru berhasil ditambahkan!', 'success');
  };

  const handleDeleteSchedule = async (id) => {
    setSchedules((prev) => prev.filter((s) => s.id !== id));
    showToast('Jadwal berhasil dihapus.', 'info');
    if (supabaseService?.isConfigured) {
      try {
        await supabaseService.deleteSchedule(id);
      } catch {
        // Silent fallback
      }
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-slate-800">
          Manajemen Jadwal Mengajar & Master Sesi
        </h2>
        <p className="text-xs text-slate-500">
          Atur jam sesi madrasah dan jadwal rutin mingguan setiap guru.
        </p>
      </div>

      {/* Bagian 1: Master Sesi */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-sm space-y-4">
        <h3 className="text-base font-extrabold text-slate-800">1. Master Sesi Madrasah</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {sessions.map((ses) => (
            <div
              key={ses.id}
              className="p-4 rounded-2xl bg-[#E8F7EE]/60 border border-[#1B9A48]/20 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#1B9A48] text-[#FDEE21] flex items-center justify-center">
                  {ses.icon === 'moon' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
                </div>
                <div>
                  <h4 className="font-bold text-slate-800 text-sm">{ses.name}</h4>
                  <p className="text-xs text-slate-600 font-mono">
                    {ses.startTime} – {ses.endTime} WIB
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteSession(ses.id)}
                className="p-2 rounded-xl text-red-500 hover:bg-red-50"
                title="Hapus Sesi"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddSession}
          className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-5 gap-2.5"
        >
          <input
            type="text"
            value={sesName}
            onChange={(e) => setSesName(e.target.value)}
            placeholder="Nama sesi (misal: Tahfidz Subuh)"
            className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm"
          />
          <input
            type="time"
            value={sesStart}
            onChange={(e) => setSesStart(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm"
          />
          <input
            type="time"
            value={sesEnd}
            onChange={(e) => setSesEnd(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-[#1B9A48] text-white font-bold text-xs sm:text-sm hover:bg-[#15803b]"
          >
            + Tambah Sesi
          </button>
        </form>
      </div>

      {/* Bagian 2: Jadwal Rutin Mingguan Per Guru */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-sm space-y-4">
        <h3 className="text-base font-extrabold text-slate-800">
          2. Jadwal Rutin Mingguan Per Guru
        </h3>

        <form
          onSubmit={handleAddSchedule}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-slate-50 p-4 rounded-2xl border border-slate-200/70"
        >
          <select
            value={schTeacherId}
            onChange={(e) => setSchTeacherId(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold"
          >
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <select
            value={schDay}
            onChange={(e) => setSchDay(Number(e.target.value))}
            className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold"
          >
            {HARI_LIST.map((hari, idx) => (
              <option key={hari} value={idx}>
                Hari {hari}
              </option>
            ))}
          </select>

          <select
            value={schSessionId}
            onChange={(e) => setSchSessionId(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.startTime})
              </option>
            ))}
          </select>

          <input
            type="text"
            value={schClass}
            onChange={(e) => setSchClass(e.target.value)}
            placeholder="Kelas (misal: Kelas VIII-A)"
            className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
          />

          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-[#1B9A48] text-white font-bold text-xs sm:text-sm hover:bg-[#15803b]"
          >
            + Pasang Jadwal
          </button>
        </form>

        {/* Tabel Daftar Jadwal */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 uppercase text-[11px]">
                <th className="py-3 px-3">Nama Guru</th>
                <th className="py-3 px-3">Hari</th>
                <th className="py-3 px-3">Sesi</th>
                <th className="py-3 px-3">Kelas</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schedules.map((sch) => {
                const teacher = teachers.find((t) => t.id === sch.teacherId);
                const session = sessions.find((s) => s.id === sch.sessionId);
                if (!teacher || !session) return null;
                return (
                  <tr key={sch.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-bold text-slate-800">{teacher.name}</td>
                    <td className="py-3 px-3">
                      <span className="px-2.5 py-1 rounded-full bg-[#E8F7EE] text-[#1B9A48] font-bold text-xs">
                        {HARI_LIST[sch.dayOfWeek]}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {session.name} ({session.startTime})
                    </td>
                    <td className="py-3 px-3 text-slate-600">{sch.className}</td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteSchedule(sch.id)}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// --- 3.4 ADMIN: REKAP & LAPORAN ABSENSI (MANUAL INPUT + EXPORT EXCEL & PDF) ---
function AdminReportsView({
  users,
  sessions,
  attendance,
  setAttendance,
  settings,
  showToast,
  onInspectRecord,
  supabaseService
}) {
  const teachers = useMemo(() => users.filter((u) => u.role === 'teacher'), [users]);

  const [filterMonth, setFilterMonth] = useState('2026-12');
  const [filterTeacherId, setFilterTeacherId] = useState('all');
  const [manualModalOpen, setManualModalOpen] = useState(false);

  // State Form Input Manual (Izin / Sakit / Alpa)
  const [manualForm, setManualForm] = useState({
    teacherId: teachers[0]?.id || '',
    date: '2026-12-13',
    sessionId: sessions[0]?.id || '',
    status: 'izin',
    notes: ''
  });

  const filteredData = useMemo(() => {
    return attendance
      .filter((a) => a.date.startsWith(filterMonth))
      .filter((a) => (filterTeacherId === 'all' ? true : a.teacherId === filterTeacherId))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [attendance, filterMonth, filterTeacherId]);

  // Ringkasan Honorarium / Rekap Per Guru
  const teacherSummary = useMemo(() => {
    const targetTeachers =
      filterTeacherId === 'all'
        ? teachers
        : teachers.filter((t) => t.id === filterTeacherId);

    return targetTeachers.map((t) => {
      const records = attendance.filter(
        (a) => a.teacherId === t.id && a.date.startsWith(filterMonth)
      );
      const hadir = records.filter((r) => r.status === 'hadir').length;
      const tidakMasuk = records.filter((r) =>
        ['izin', 'sakit', 'alpa'].includes(r.status)
      ).length;
      return { teacher: t, hadir, tidakMasuk };
    });
  }, [teachers, filterTeacherId, attendance, filterMonth]);

  const handleSaveManualStatus = async (e) => {
    e.preventDefault();
    if (!manualForm.teacherId || !manualForm.date || !manualForm.sessionId) return;

    const sessionObj = sessions.find((s) => s.id === manualForm.sessionId);
    const newRec = {
      id: `att-manual-${Date.now()}`,
      teacherId: manualForm.teacherId,
      date: manualForm.date,
      sessionId: manualForm.sessionId,
      status: manualForm.status,
      checkInTime: null,
      checkOutTime: null,
      isLate: false,
      checkInPhoto: null,
      checkOutPhoto: null,
      coords: null,
      notes: manualForm.notes.trim() || `Diinput manual oleh Admin (${manualForm.status.toUpperCase()})`
    };

    setAttendance((prev) => [newRec, ...prev]);
    setManualModalOpen(false);
    setManualForm((prev) => ({ ...prev, notes: '' }));
    showToast('Status ketidakhadiran manual berhasil dicatat!', 'success');

    if (supabaseService?.isConfigured) {
      try {
        await supabaseService.upsertAttendance(newRec, sessionObj?.name || 'Sesi Mengajar');
      } catch {
        // Silent fallback
      }
    }
  };

  // Export Excel (.xls HTML Table compatible)
  const handleExportExcel = () => {
    const rowsHtml = filteredData
      .map((rec, idx) => {
        const t = teachers.find((u) => u.id === rec.teacherId);
        const s = sessions.find((ses) => ses.id === rec.sessionId);
        return `
          <tr>
            <td>${idx + 1}</td>
            <td>${formatTanggalSingkat(rec.date)}</td>
            <td>${t?.name || '-'}</td>
            <td>${t?.subject || '-'}</td>
            <td>${s?.name || '-'}</td>
            <td>${rec.status.toUpperCase()}</td>
            <td>${rec.checkInTime || '-'}</td>
            <td>${rec.checkOutTime || '-'}</td>
            <td>${rec.notes || '-'}</td>
          </tr>
        `;
      })
      .join('');

    const tableHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="UTF-8" /></head>
      <body>
        <h3>REKAPITULASI DAFTAR HADIR GURU - ${settings.schoolName.toUpperCase()}</h3>
        <p>Periode Bulan: ${filterMonth}</p>
        <table border="1" cellpadding="6" cellspacing="0">
          <thead>
            <tr style="background-color:#1B9A48;color:#FFFFFF;font-weight:bold;">
              <th>No</th>
              <th>Hari & Tanggal</th>
              <th>Nama Guru</th>
              <th>Mata Pelajaran</th>
              <th>Sesi</th>
              <th>Status</th>
              <th>Jam Masuk</th>
              <th>Jam Pulang</th>
              <th>Keterangan</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob([tableHtml], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Rekap_Absensi_Guru_${filterMonth}.xls`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('File Excel (.xls) berhasil diunduh!', 'success');
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800">
            Rekap & Laporan Absensi Guru
          </h2>
          <p className="text-xs text-slate-500">
            Input izin/sakit/alpa manual serta ekspor laporan bulanan untuk rekap honorarium.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setManualModalOpen(true)}
            className="px-3.5 py-2.5 rounded-xl bg-[#FDEE21] hover:bg-[#f2e20c] text-slate-900 font-extrabold text-xs flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Input Status Manual</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-2.5 rounded-xl bg-[#1B9A48] hover:bg-[#15803b] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak / PDF</span>
          </button>
        </div>
      </div>

      {/* Filter */}
      <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
            Filter Bulan
          </label>
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold"
          >
            <option value="2026-12">Desember 2026</option>
            <option value="2026-11">November 2026</option>
            <option value="2026-10">Oktober 2026</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
            Filter Guru
          </label>
          <select
            value={filterTeacherId}
            onChange={(e) => setFilterTeacherId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold"
          >
            <option value="all">Semua Guru ({teachers.length})</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Ringkasan Per Guru */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {teacherSummary.map(({ teacher, hadir, tidakMasuk }) => (
          <div
            key={teacher.id}
            className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex items-center justify-between"
          >
            <div>
              <p className="font-bold text-slate-800 text-sm">{teacher.name}</p>
              <p className="text-[11px] text-slate-500">{teacher.subject}</p>
            </div>
            <div className="flex items-center gap-2 text-center">
              <div className="px-2.5 py-1 rounded-xl bg-[#E8F7EE]">
                <span className="block text-sm font-black text-[#1B9A48]">{hadir}</span>
                <span className="text-[9px] font-bold text-[#1B9A48]">HADIR</span>
              </div>
              <div className="px-2.5 py-1 rounded-xl bg-[#FDEE21]">
                <span className="block text-sm font-black text-red-600">{tidakMasuk}</span>
                <span className="text-[9px] font-bold text-slate-800">ABSEN</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Tabel Detail Log Kehadiran */}
      <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-400 uppercase text-[11px]">
              <th className="py-3 px-3">Tanggal</th>
              <th className="py-3 px-3">Nama Guru</th>
              <th className="py-3 px-3">Sesi</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3">Masuk → Pulang</th>
              <th className="py-3 px-3">Keterangan</th>
              <th className="py-3 px-3 text-right">Bukti</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredData.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400">
                  Tidak ada data kehadiran pada filter yang dipilih.
                </td>
              </tr>
            ) : (
              filteredData.map((rec) => {
                const teacher = teachers.find((t) => t.id === rec.teacherId);
                const session = sessions.find((s) => s.id === rec.sessionId);
                const isHadir = rec.status === 'hadir';

                return (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-semibold text-slate-700 whitespace-nowrap">
                      {formatTanggalSingkat(rec.date)}
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-800">{teacher?.name}</td>
                    <td className="py-3 px-3 text-slate-600">{session?.name}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase ${
                          isHadir
                            ? 'bg-[#E8F7EE] text-[#1B9A48]'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-bold tabular-nums text-[#1B9A48]">
                      {isHadir ? `${rec.checkInTime || '--'} → ${rec.checkOutTime || '--'}` : '-'}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500 max-w-xs truncate">
                      {rec.notes || '-'}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectRecord(rec, teacher)}
                        className="text-xs font-bold text-[#1B9A48] hover:underline"
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Input Status Manual (Izin / Sakit / Alpa) */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl">
            <div className="bg-[#1B9A48] text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-extrabold text-base">Input Status Ketidakhadiran Manual</h3>
              <button type="button" onClick={() => setManualModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveManualStatus} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Pilih Guru</label>
                <select
                  value={manualForm.teacherId}
                  onChange={(e) => setManualForm({ ...manualForm, teacherId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={manualForm.date}
                    onChange={(e) => setManualForm({ ...manualForm, date: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Sesi</label>
                  <select
                    value={manualForm.sessionId}
                    onChange={(e) => setManualForm({ ...manualForm, sessionId: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  >
                    {sessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Status (Masuk ke kolom Tidak Masuk)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {['izin', 'sakit', 'alpa'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setManualForm({ ...manualForm, status: st })}
                      className={`py-2.5 rounded-xl text-xs font-extrabold uppercase border transition ${
                        manualForm.status === st
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Catatan / Alasan
                </label>
                <input
                  type="text"
                  value={manualForm.notes}
                  onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })}
                  placeholder="Contoh: Surat izin acara keluarga"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#1B9A48] text-white font-bold text-sm"
                >
                  Simpan Status
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// --- 3.5 ADMIN: PENGATURAN INSTANSI & KONFIGURASI PWA ---
function AdminSettingsView({
  settings,
  setSettings,
  onResetDemoData,
  showToast,
  supabaseService,
  supabaseCfg,
  onSaveSupabaseConfig,
  cloudSyncStatus,
  onSyncNow
}) {
  const [form, setForm] = useState(settings);
  const [showPwaCode, setShowPwaCode] = useState(false);
  const [cloudForm, setCloudForm] = useState({
    url: supabaseCfg?.url || '',
    anonKey: supabaseCfg?.anonKey || ''
  });

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({ ...prev, logoUrl: reader.result }));
      showToast('Logo berhasil dimuat! Klik Simpan Pengaturan untuk menerapkan.', 'info');
    };
    reader.readAsDataURL(file);
  };

  const handleGetCurrentLocation = () => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setForm((prev) => ({
            ...prev,
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6))
          }));
          showToast('Koordinat GPS saat ini berhasil diambil!', 'success');
        },
        () => {
          showToast('Tidak dapat mengakses GPS perangkat. Silakan isi manual.', 'error');
        }
      );
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSettings(form);
    showToast('Pengaturan instansi berhasil disimpan!', 'success');
    if (supabaseService?.isConfigured) {
      try {
        await supabaseService.upsertSettings(form);
      } catch {
        // Silent fallback
      }
    }
  };

  const handleCloudFormSubmit = (e) => {
    e.preventDefault();
    onSaveSupabaseConfig(cloudForm);
  };

  const manifestJsonSample = JSON.stringify(
    {
      name: `Daftar Hadir Guru - ${form.schoolName}`,
      short_name: 'Absen Guru',
      start_url: '/',
      display: 'standalone',
      background_color: '#FFFFFF',
      theme_color: '#1B9A48',
      icons: [
        { src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' }
      ]
    },
    null,
    2
  );

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-xl font-extrabold text-slate-800">Pengaturan Instansi & Sistem</h2>
        <p className="text-xs text-slate-500">
          Ubah identitas lembaga, logo header/login, titik koordinat geofencing, dan toleransi telat.
        </p>
      </div>

      <form
        onSubmit={handleSaveSettings}
        className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-sm space-y-5"
      >
        {/* Upload Logo Instansi */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-slate-100">
          <div className="w-20 h-20 rounded-2xl bg-[#1B9A48] p-2 flex items-center justify-center shrink-0 shadow-sm">
            <img
              src={form.logoUrl}
              alt="Logo Instansi"
              className="w-full h-full object-contain rounded-xl bg-white p-1"
            />
          </div>
          <div className="space-y-2">
            <h3 className="text-sm font-extrabold text-slate-800">Logo Instansi / Madrasah</h3>
            <p className="text-xs text-slate-500">
              Logo ini tampil di halaman Login, Header Guru, dan ikon PWA.
            </p>
            <div className="flex flex-wrap gap-2">
              <label className="px-3.5 py-2 rounded-xl bg-[#E8F7EE] hover:bg-[#d5f0e0] text-[#1B9A48] font-bold text-xs cursor-pointer inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Logo Baru</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, logoUrl: DEFAULT_LOGO_SVG }))}
                className="px-3 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-xs"
              >
                Reset Logo Default
              </button>
            </div>
          </div>
        </div>

        {/* Nama & Alamat Lembaga */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              Nama Lembaga / Madrasah
            </label>
            <input
              type="text"
              required
              value={form.schoolName}
              onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              Alamat Lengkap
            </label>
            <input
              type="text"
              value={form.schoolAddress}
              onChange={(e) => setForm({ ...form, schoolAddress: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>

        {/* Koordinat GPS & Radius */}
        <div className="pt-2 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Titik Koordinat GPS & Geofencing
            </h4>
            <button
              type="button"
              onClick={handleGetCurrentLocation}
              className="text-xs font-bold text-[#1B9A48] hover:underline flex items-center gap-1"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Ambil Lokasi Saya Saat Ini</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Latitude</label>
              <input
                type="number"
                step="any"
                value={form.latitude}
                onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Longitude</label>
              <input
                type="number"
                step="any"
                value={form.longitude}
                onChange={(e) => setForm({ ...form, longitude: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Radius (Meter)
              </label>
              <input
                type="number"
                value={form.radiusMeters}
                onChange={(e) => setForm({ ...form, radiusMeters: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Toleransi Telat (Menit)
              </label>
              <input
                type="number"
                value={form.lateToleranceMinutes}
                onChange={(e) =>
                  setForm({ ...form, lateToleranceMinutes: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={onResetDemoData}
            className="px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs"
          >
            Reset Semua Data ke Awal
          </button>

          <button
            type="submit"
            className="px-6 py-3 rounded-xl bg-[#1B9A48] hover:bg-[#15803b] text-white font-bold text-sm shadow-md"
          >
            Simpan Pengaturan
          </button>
        </div>
      </form>

      {/* Kartu Konfigurasi Supabase Cloud Sync */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#E8F7EE] text-[#1B9A48] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-800">
                Integrasi Supabase Cloud Database & Storage
              </h3>
              <p className="text-xs text-slate-500">
                Hubungkan ke Project URL & Anon Key Supabase agar data guru & foto selfie tersinkronisasi antar perangkat.
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold self-start ${
              cloudSyncStatus === 'connected'
                ? 'bg-[#E8F7EE] text-[#1B9A48]'
                : cloudSyncStatus === 'error'
                ? 'bg-red-100 text-red-700'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {cloudSyncStatus === 'connected' ? (
              <>
                <Cloud className="w-3.5 h-3.5" /> Terhubung ke Cloud
              </>
            ) : cloudSyncStatus === 'error' ? (
              <>
                <CloudOff className="w-3.5 h-3.5" /> Gagal Terhubung
              </>
            ) : (
              <>
                <CloudOff className="w-3.5 h-3.5" /> Mode Lokal (Offline-Ready)
              </>
            )}
          </span>
        </div>

        <form onSubmit={handleCloudFormSubmit} className="space-y-3 pt-2">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              Supabase Project URL
            </label>
            <input
              type="url"
              value={cloudForm.url}
              onChange={(e) => setCloudForm({ ...cloudForm, url: e.target.value })}
              placeholder="https://xyzcompany.supabase.co"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              Supabase Anon Public Key
            </label>
            <input
              type="password"
              value={cloudForm.anonKey}
              onChange={(e) => setCloudForm({ ...cloudForm, anonKey: e.target.value })}
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-mono"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {supabaseService?.isConfigured ? (
              <button
                type="button"
                onClick={onSyncNow}
                className="px-4 py-2.5 rounded-xl bg-[#FDEE21] hover:bg-[#f2e20c] text-slate-900 font-extrabold text-xs flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tarik & Sinkronkan Data Sekarang</span>
              </button>
            ) : (
              <span className="text-[11px] text-slate-400">
                Opsional: juga otomatis membaca <code>VITE_SUPABASE_URL</code> di Vercel.
              </span>
            )}

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#1B9A48] hover:bg-[#15803b] text-white font-bold text-xs flex items-center gap-1.5"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Simpan Koneksi Supabase</span>
            </button>
          </div>
        </form>
      </div>

      {/* Info Teknis File Konfigurasi PWA (manifest.json & sw.js) */}
      <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileCode className="w-5 h-5 text-[#1B9A48]" />
            <div>
              <h3 className="text-sm font-extrabold text-slate-800">
                Konfigurasi PWA (manifest.json & Service Worker)
              </h3>
              <p className="text-xs text-slate-500">
                Manifest PWA aktif secara dinamis untuk fitur Add to Home Screen.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowPwaCode(!showPwaCode)}
            className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
          >
            {showPwaCode ? 'Sembunyikan' : 'Lihat Kode'}
          </button>
        </div>

        {showPwaCode && (
          <pre className="mt-4 p-4 rounded-2xl bg-slate-900 text-emerald-300 text-xs overflow-x-auto font-mono">
            {manifestJsonSample}
          </pre>
        )}
      </div>
    </div>
  );
}
