import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, Bell, Building2, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight,
  Clock3, Download, Eye, FileText, Info, LayoutDashboard, LogOut, Menu, Plus, RefreshCw,
  Save, ShieldCheck, Stethoscope, Trash2, UserRound, Users, X,
} from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { PdfPreviewModal } from '../components/PdfPreviewModal.jsx';
import {
  api,
  downloadAuthorizedPdf,
  extractApiErrorMessage,
  getApiErrorMessage,
  withAuthRefresh,
} from '../services/api.js';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { DoctorClinicsSection } from '../components/DoctorClinicsSection.jsx';
import { ThemeToggle } from '../components/ThemeToggle.jsx';

const navigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'appointments', label: 'My Appointments', icon: CalendarDays },
  { id: 'patients', label: 'My Patients', icon: Users },
  { id: 'prescriptions', label: 'Prescriptions', icon: FileText },
  { id: 'records', label: 'Medical Records', icon: ShieldCheck },
  { id: 'availability', label: 'Availability & Schedule', icon: Clock3 },
  { id: 'clinics', label: 'My Clinics & Hospitals', icon: Building2 },
  { id: 'profile', label: 'My Profile', icon: UserRound },
];

const appointmentStatusColors = ['#14b8a6', '#f59e0b', '#2563eb', '#f43f5e', '#94a3b8'];

function fullName(user) {
  return [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Doctor';
}

function patientId(appointment) {
  const patient = appointment.patientId;
  return typeof patient === 'string' ? patient : patient?._id;
}

function dateTime(value) {
  if (!value) return 'Time unavailable';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function localDateTimeValue(value) {
  if (!value) return '';
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function dateInputValue(value) {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isSameLocalDay(value, reference) {
  const format = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'numeric', day: 'numeric' });
  return format.format(new Date(value)) === format.format(new Date(reference));
}

function statusStyle(status) {
  if (status === 'completed') return 'cs-tone-teal';
  if (status === 'confirmed') return 'cs-tone-blue';
  if (status === 'cancelled' || status === 'no_show') return 'cs-tone-slate';
  return 'cs-tone-amber';
}

function startOfBucket(value, range) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  if (range === 'weekly') {
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  } else if (range === 'monthly') {
    date.setDate(1);
  }
  return date;
}

function shiftBucket(value, range, amount) {
  const date = new Date(value);
  if (range === 'weekly') date.setDate(date.getDate() + amount * 7);
  else if (range === 'monthly') date.setMonth(date.getMonth() + amount);
  else date.setDate(date.getDate() + amount);
  return date;
}

function bucketKey(value) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatBucketLabel(value, range) {
  const date = new Date(value);
  return new Intl.DateTimeFormat(undefined, range === 'monthly'
    ? { month: 'short', year: '2-digit' }
    : { month: 'short', day: 'numeric' }).format(date);
}

function appointmentTrend(appointments, range, now) {
  const bucketCount = range === 'daily' ? 7 : range === 'weekly' ? 8 : 6;
  const currentBucket = startOfBucket(now, range);
  const firstBucket = shiftBucket(currentBucket, range, -(bucketCount - 1));
  const buckets = Array.from({ length: bucketCount }, (_, index) => {
    const date = shiftBucket(firstBucket, range, index);
    return { key: bucketKey(date), date: formatBucketLabel(date, range), appointments: 0, completed: 0 };
  });
  const counts = new Map(buckets.map((bucket) => [bucket.key, bucket]));

  appointments.forEach((appointment) => {
    const slot = new Date(appointment.bookingDetails?.slotStartTime);
    if (Number.isNaN(slot.getTime()) || slot > new Date(now) || slot < firstBucket) return;
    const bucket = counts.get(bucketKey(startOfBucket(slot, range)));
    if (!bucket) return;
    bucket.appointments += 1;
    if (appointment.status === 'completed') bucket.completed += 1;
  });
  return buckets;
}

function buildProfileFormState(doctorProfile, doctorUser) {
  const provider =
    doctorProfile?.providerId && typeof doctorProfile.providerId === 'object'
      ? doctorProfile.providerId
      : null;

  return {
    firstName: doctorUser?.firstName || '',
    lastName: doctorUser?.lastName || '',
    phone: doctorUser?.phone || '',
    specialty: doctorProfile?.specialty || '',
    qualifications: (doctorProfile?.qualifications || []).join(', '),
    experience: doctorProfile?.experience ?? '',
    consultationFee: doctorProfile?.consultationFee ?? '',
    bio: doctorProfile?.bio || '',
    languages: (doctorProfile?.languages || []).join(', '),
    clinicName: provider?.name || '',
    clinicAddress: provider?.address?.street || '',
    clinicCity: provider?.address?.city || '',
    clinicState: provider?.address?.state || '',
  };
}

export function DoctorDashboardPage({ theme, onToggleTheme }) {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();
  const [section, setSection] = useState('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [appointmentTrendRange, setAppointmentTrendRange] = useState('daily');
  const [appointmentDetails, setAppointmentDetails] = useState(null);
  const [profile, setProfile] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [slots, setSlots] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [sharedRecords, setSharedRecords] = useState([]);
  const [sharedRecordsLoading, setSharedRecordsLoading] = useState(true);
  const [sharedRecordsError, setSharedRecordsError] = useState('');
  const [sharedRecordsReloadKey, setSharedRecordsReloadKey] = useState(0);
  const [sharedRecordActionId, setSharedRecordActionId] = useState('');
  const [sharedRecordActionError, setSharedRecordActionError] = useState('');
  const [sharedAppointmentDetails, setSharedAppointmentDetails] = useState(null);
  const [previewReport, setPreviewReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [currentDate] = useState(() => new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }));
  const [profileError, setProfileError] = useState('');
  const [appointmentError, setAppointmentError] = useState('');
  const [slotError, setSlotError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [actionId, setActionId] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [selectedAppointment, setSelectedAppointment] = useState('');
  const [notes, setNotes] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [selectedPhotoFile, setSelectedPhotoFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoNotice, setPhotoNotice] = useState('');
  const [profileImageError, setProfileImageError] = useState(false);
  const [headerImageError, setHeaderImageError] = useState(false);
  const [photoPreviewOpen, setPhotoPreviewOpen] = useState(false);
  const photoInputRef = useRef(null);
  const [slotSaving, setSlotSaving] = useState(false);
  const [editingSlot, setEditingSlot] = useState(null);
  const [editSlotValues, setEditSlotValues] = useState({ startTime: '', endTime: '' });
  const [availabilityForm, setAvailabilityForm] = useState({
    weekday: '1',
    startDate: '',
    weeks: '4',
    startTime: '09:00',
    endTime: '12:00',
    duration: '30',
  });
  const [profileForm, setProfileForm] = useState(null);
  const [prescriptionDraft, setPrescriptionDraft] = useState({
    appointmentId: '',
    diagnosis: '',
    name: '',
    dosage: '',
    frequency: '',
    duration: '',
    instructions: '',
  });
  const [prescriptionSaving, setPrescriptionSaving] = useState(false);

  function requestDashboard() {
    return Promise.allSettled([
      withAuthRefresh(() => api.get('/doctors/profile')),
      withAuthRefresh(() => api.get('/appointments/doctor-schedule')),
      withAuthRefresh(() => api.get('/doctors/slots/my')),
      withAuthRefresh(() => api.get('/prescriptions/doctor', { params: { page: 1, limit: 50 } })),
    ]);
  }

  function applyDashboardResults([
    profileResult,
    appointmentResult,
    slotResult,
    prescriptionResult,
  ]) {
    setActionError('');

    if (profileResult.status === 'fulfilled') {
      const { profile: doctorProfile, user: doctorUser } = profileResult.value.data.data;
      setProfile(doctorProfile);
      setProfileImageError(false);
      setHeaderImageError(false);
      setProfileForm(buildProfileFormState(doctorProfile, doctorUser));
      setProfileError('');
    } else if (profileResult.reason?.response?.status === 404) {
      setProfile(null);
      setProfileForm(buildProfileFormState(null, user));
      setProfileError('');
    } else {
      setProfileError(getApiErrorMessage(profileResult.reason, 'Doctor profile could not be loaded.'));
    }

    if (appointmentResult.status === 'fulfilled') {
      setAppointments(appointmentResult.value.data.data.appointments || []);
      setAppointmentError('');
    } else {
      setAppointmentError(getApiErrorMessage(appointmentResult.reason, 'Appointments could not be loaded.'));
    }

    if (slotResult.status === 'fulfilled') {
      setSlots(slotResult.value.data.data.slots || []);
      setSlotError('');
    } else {
      setSlotError(getApiErrorMessage(slotResult.reason, 'Availability could not be loaded.'));
    }
    if (prescriptionResult.status === 'fulfilled') {
      setPrescriptions(prescriptionResult.value.data.data.prescriptions || []);
    } else {
      setActionError(getApiErrorMessage(prescriptionResult.reason, 'Prescriptions could not be loaded.'));
    }
  }

  async function refreshDoctorProfile() {
    try {
      const { data } = await withAuthRefresh(() => api.get('/doctors/profile'));
      const { profile: doctorProfile, user: doctorUser } = data.data;
      setProfile(doctorProfile);
      setProfileForm(buildProfileFormState(doctorProfile, doctorUser));
    } catch {
      // Ignore silent background sync errors
    }
  }

  async function loadDashboard() {
    setLoading(true);
    const results = await requestDashboard();
    applyDashboardResults(results);
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    requestDashboard().then((results) => {
      if (active) {
        applyDashboardResults(results);
        setLoading(false);
      }
    });
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.firstName, user?.lastName, user?.phone]);

  useEffect(() => {
    if (section !== 'records') return undefined;
    let active = true;
    withAuthRefresh(() => api.get('/consents/shared'))
      .then((response) => {
        if (!active) return;
        setSharedRecords(response.data.data.records || []);
        setSharedRecordsError('');
      })
      .catch((error) => {
        if (!active) return;
        if (error.response?.status === 401) setUser(null);
        setSharedRecordsError(getApiErrorMessage(error, 'Shared medical records could not be loaded.'));
      })
      .finally(() => {
        if (active) setSharedRecordsLoading(false);
      });
    return () => { active = false; };
  }, [section, setUser, sharedRecordsReloadKey]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const todayAppointments = appointments.filter((appointment) => {
    const startTime = appointment.bookingDetails?.slotStartTime;
    return appointment.status !== 'cancelled'
      && startTime
      && isSameLocalDay(startTime, now);
  });
  const pendingCount = appointments.filter((appointment) => appointment.status === 'booked').length;
  const completedCount = appointments.filter((appointment) => appointment.status === 'completed').length;

  const patientsById = new Map();
  appointments.forEach((appointment) => {
    const id = patientId(appointment);
    if (id && appointment.patientId && typeof appointment.patientId === 'object') {
      patientsById.set(id, appointment.patientId);
    }
  });
  const patients = [...patientsById.entries()].map(([id, patient]) => ({ id, patient }));

  const todaySchedule = [...todayAppointments].sort(
    (first, second) => Date.parse(first.bookingDetails?.slotStartTime) - Date.parse(second.bookingDetails?.slotStartTime)
  );

  const recentPatients = patients.map((entry) => {
    const patientAppointments = appointments.filter((appointment) => patientId(appointment) === entry.id);
    const pastAppointments = patientAppointments
      .filter((appointment) => Date.parse(appointment.bookingDetails?.slotStartTime) <= now)
      .sort((first, second) => Date.parse(second.bookingDetails.slotStartTime) - Date.parse(first.bookingDetails.slotStartTime));
    const nextAppointments = patientAppointments
      .filter((appointment) => ['booked', 'confirmed'].includes(appointment.status)
        && Date.parse(appointment.bookingDetails?.slotStartTime) > now)
      .sort((first, second) => Date.parse(first.bookingDetails.slotStartTime) - Date.parse(second.bookingDetails.slotStartTime));
    return {
      ...entry,
      lastAppointment: pastAppointments[0] || null,
      nextAppointment: nextAppointments[0] || null,
    };
  }).sort((first, second) => {
    const firstDate = first.lastAppointment ? Date.parse(first.lastAppointment.bookingDetails.slotStartTime) : Number.NEGATIVE_INFINITY;
    const secondDate = second.lastAppointment ? Date.parse(second.lastAppointment.bookingDetails.slotStartTime) : Number.NEGATIVE_INFINITY;
    return secondDate - firstDate;
  }).slice(0, 4);

  const appointmentTrendData = appointmentTrend(
    appointments,
    appointmentTrendRange,
    now
  );
  const appointmentStatusData = [
    { name: 'Confirmed', value: appointments.filter((appointment) => appointment.status === 'confirmed').length },
    { name: 'Pending', value: appointments.filter((appointment) => appointment.status === 'booked').length },
    { name: 'Completed', value: completedCount },
    { name: 'Cancelled', value: appointments.filter((appointment) => appointment.status === 'cancelled').length },
    { name: 'No-show', value: appointments.filter((appointment) => appointment.status === 'no_show').length },
  ];
  const sectionDescription = {
    overview: 'A clear view of today’s schedule, patient activity, and practice performance.',
    appointments: 'Review appointment requests, update visit status, and add private consultation notes.',
    patients: 'Patients shown here are associated with appointments assigned to you.',
    prescriptions: 'Create prescriptions for completed consultations and review those you have issued.',
    records: 'Patient-authorized records shared specifically with your account.',
    availability: 'Plan date-specific appointment slots and keep your schedule up to date.',
    clinics: 'Register and manage your clinics and hospitals for administrator review.',
    profile: 'Manage your professional profile, clinic details, and verification status.',
  }[section];
  const selectedPatient = patients.find((entry) => entry.id === selectedPatientId);
  const appointmentForNotes = appointments.find((appointment) => appointment._id === selectedAppointment);
  let profileVerificationMessage = 'Pending admin verification';
  if (user?.isVerified) profileVerificationMessage = 'Verified';
  if (profile?.verificationStatus === 'rejected') {
    profileVerificationMessage = 'Rejected — update and contact an administrator';
  }
  const linkedProvider =
    profile?.providerId && typeof profile.providerId === 'object' ? profile.providerId : null;
  const currentUserId = String(user?.id || user?._id || '');
  const isSharedReadOnlyClinic = Boolean(
    linkedProvider && (!linkedProvider.createdBy || String(linkedProvider.createdBy) !== currentUserId)
  );
  const displayedPhotoUrl = previewUrl || (profile?.profileImage && !profileImageError ? profile.profileImage : '');

  async function updateAppointment(appointment, action) {
    setActionError('');
    setActionNotice('');
    setActionId(appointment._id);
    try {
      if (action === 'cancel') {
        await withAuthRefresh(() => api.patch(`/appointments/${appointment._id}/cancel`, {
          reason: 'Cancelled by doctor',
        }));
      } else {
        await withAuthRefresh(() => api.patch(`/appointments/${appointment._id}/status`, { status: action }));
      }
      let notice = 'Consultation marked complete.';
      if (action === 'confirmed') {
        notice = 'Appointment accepted.';
      } else if (action === 'cancel') {
        notice = 'Appointment rejected.';
      }
      setActionNotice(notice);
      await loadDashboard();
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Appointment could not be updated.'));
    } finally {
      setActionId('');
    }
  }

  async function saveNotes(event) {
    event.preventDefault();
    if (!appointmentForNotes) return;
    setActionError('');
    setActionNotice('');
    setActionId(appointmentForNotes._id);
    try {
      await withAuthRefresh(() => api.patch(`/appointments/${appointmentForNotes._id}/notes`, {
        consultationNotes: notes,
      }));
      setAppointments((current) => current.map((appointment) =>
        appointment._id === appointmentForNotes._id
          ? { ...appointment, consultationNotes: notes }
          : appointment
      ));
      setActionNotice('Consultation notes saved for this appointment.');
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Consultation notes could not be saved.'));
    } finally {
      setActionId('');
    }
  }

  async function viewSharedAppointment(record) {
    setSharedRecordActionError('');
    setSharedRecordActionId(record.recordId);
    try {
      const response = await withAuthRefresh(() => api.get(`/appointments/${record.recordId}`));
      setSharedAppointmentDetails(response.data.data.appointment);
    } catch (error) {
      if (error.response?.status === 401) setUser(null);
      setSharedRecordActionError(getApiErrorMessage(error, 'This shared appointment record is no longer available.'));
    } finally {
      setSharedRecordActionId('');
    }
  }

  function previewSharedReport(record) {
    setSharedRecordActionError('');
    setPreviewReport({
      id: record.recordId,
      filename: record.recordName || `lab-report-${record.recordId}.pdf`,
      details: `${record.patientName || 'Patient'} · Shared ${dateTime(record.sharedAt)} · Consent expires ${dateTime(record.expiresAt)}`,
    });
  }

  async function downloadSharedReport(record) {
    setSharedRecordActionId(record.recordId);
    setSharedRecordActionError('');
    try {
      await downloadAuthorizedPdf(
        `/reports/${record.recordId}/download`,
        record.recordName || `lab-report-${record.recordId}.pdf`
      );
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setSharedRecordActionError(requestError.response
        ? await extractApiErrorMessage(requestError, 'The shared report could not be downloaded.')
        : requestError.message || 'The shared report could not be downloaded.');
    } finally {
      setSharedRecordActionId('');
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (!profileForm) return;
    setActionError('');
    setActionNotice('');

    const isCreatingProfile = !profile;
    const clinicFields = {
      clinicName: profileForm.clinicName.trim(),
      clinicAddress: profileForm.clinicAddress.trim(),
      clinicCity: profileForm.clinicCity.trim(),
      clinicState: profileForm.clinicState.trim(),
    };
    const hasAllClinicFields = Boolean(
      clinicFields.clinicName &&
      clinicFields.clinicAddress &&
      clinicFields.clinicCity &&
      clinicFields.clinicState
    );
    const hasAnyClinicField = Boolean(
      clinicFields.clinicName ||
      clinicFields.clinicAddress ||
      clinicFields.clinicCity ||
      clinicFields.clinicState
    );
    const clinicChanged =
      !isSharedReadOnlyClinic &&
      (clinicFields.clinicName !== (linkedProvider?.name || '').trim() ||
        clinicFields.clinicAddress !== (linkedProvider?.address?.street || '').trim() ||
        clinicFields.clinicCity !== (linkedProvider?.address?.city || '').trim() ||
        clinicFields.clinicState !== (linkedProvider?.address?.state || '').trim());

    if (isCreatingProfile && !hasAllClinicFields) {
      setActionError('Please enter Clinic / Hospital Name, Address, City, and State.');
      return;
    }
    if (!isCreatingProfile && clinicChanged && hasAnyClinicField && !hasAllClinicFields) {
      setActionError('Please fill Clinic / Hospital Name, Address, City, and State completely.');
      return;
    }
    if (!isCreatingProfile && !linkedProvider && hasAnyClinicField && !hasAllClinicFields) {
      setActionError('Please fill Clinic / Hospital Name, Address, City, and State completely.');
      return;
    }

    setProfileSaving(true);
    const payload = {
      firstName: profileForm.firstName,
      lastName: profileForm.lastName,
      phone: profileForm.phone,
      specialty: profileForm.specialty,
      bio: profileForm.bio,
      experience: profileForm.experience === '' ? undefined : Number(profileForm.experience),
      consultationFee: profileForm.consultationFee === '' ? undefined : Number(profileForm.consultationFee),
      qualifications: profileForm.qualifications.split(',').map((item) => item.trim()).filter(Boolean),
      languages: profileForm.languages.split(',').map((item) => item.trim()).filter(Boolean),
    };
    if ((isCreatingProfile && hasAllClinicFields) || (!isCreatingProfile && clinicChanged && hasAllClinicFields)) {
      payload.clinicName = clinicFields.clinicName;
      payload.clinicAddress = clinicFields.clinicAddress;
      payload.clinicCity = clinicFields.clinicCity;
      payload.clinicState = clinicFields.clinicState;
    }

    try {
      const { data } = await withAuthRefresh(() => (
        profile
          ? api.put('/doctors/profile', payload)
          : api.post('/doctors/profile', payload)
      ));
      let nextProfile = data.data.profile;
      setProfile(nextProfile);
      setProfileForm(buildProfileFormState(nextProfile, data.data.user));
      setUser(data.data.user);

      const pendingClinicReview = nextProfile?.providerId?.pendingUpdate?.status === 'pending';

      if (isCreatingProfile && selectedPhotoFile) {
        setPhotoUploading(true);
        setPhotoError('');
        setPhotoNotice('');
        const formData = new FormData();
        formData.append('image', selectedPhotoFile);
        try {
          const photoResponse = await withAuthRefresh(() =>
            api.post('/doctors/profile/image', formData, {
              headers: { 'Content-Type': undefined },
            })
          );
          const uploadedUrl = photoResponse?.data?.data?.profileImage || photoResponse?.data?.data?.profile?.profileImage || '';
          nextProfile = photoResponse?.data?.data?.profile || (nextProfile ? { ...nextProfile, profileImage: uploadedUrl } : nextProfile);
          setProfile(nextProfile);
          setProfileImageError(false);
          setHeaderImageError(false);
          clearSelectedPhoto();
          setPhotoNotice('Profile photo uploaded.');
          setActionNotice('Profile, clinic details, and photo submitted for review.');
        } catch (photoRequestError) {
          if (photoRequestError.response?.status === 401) {
            setUser(null);
            return;
          }
          if (photoRequestError.response?.status === 503) {
            setPhotoError('Profile saved, but image upload is unavailable because Cloudinary is not configured on the server.');
          } else {
            setPhotoError(getApiErrorMessage(photoRequestError, 'Profile saved, but the photo could not be uploaded. Try uploading again.'));
          }
          setActionNotice('Profile submitted for review.');
        } finally {
          setPhotoUploading(false);
        }
      } else if (isCreatingProfile) {
        setActionNotice('Profile and clinic details submitted for review.');
      } else if (clinicChanged && pendingClinicReview) {
        setActionNotice('Profile saved. Clinic/hospital changes were submitted for administrator review while approved details remain active.');
      } else if (clinicChanged) {
        setActionNotice('Profile and clinic/hospital details saved for administrator review.');
      } else {
        setActionNotice('Profile updated.');
      }
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Profile could not be updated.'));
    } finally {
      setProfileSaving(false);
    }
  }

  function handlePhotoSelect(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setPhotoError('Please choose a JPEG, PNG, or WebP image.');
      setPhotoNotice('');
      event.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setPhotoError('Profile image must be 2 MB or smaller.');
      setPhotoNotice('');
      event.target.value = '';
      return;
    }

    setPhotoError('');
    setPhotoNotice('');
    setProfileImageError(false);
    setSelectedPhotoFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function clearSelectedPhoto() {
    setSelectedPhotoFile(null);
    setPreviewUrl('');
    setPhotoError('');
    setPhotoPreviewOpen(false);
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
  }

  async function uploadProfilePhoto() {
    if (!selectedPhotoFile || photoUploading || !profile) return;

    setPhotoUploading(true);
    setPhotoError('');
    setPhotoNotice('');
    const formData = new FormData();
    formData.append('image', selectedPhotoFile);

    try {
      const { data } = await withAuthRefresh(() =>
        api.post('/doctors/profile/image', formData, {
          headers: { 'Content-Type': undefined },
        })
      );
      const updatedUrl = data?.data?.profileImage || data?.data?.profile?.profileImage || '';
      setProfile((current) => data?.data?.profile || (current ? { ...current, profileImage: updatedUrl } : current));
      setProfileImageError(false);
      setHeaderImageError(false);
      setSelectedPhotoFile(null);
      setPreviewUrl('');
      if (photoInputRef.current) {
        photoInputRef.current.value = '';
      }
      setPhotoNotice('Profile photo updated.');
    } catch (error) {
      if (error.response?.status === 401) {
        setUser(null);
        return;
      }
      if (error.response?.status === 503) {
        setPhotoError('Image upload is currently unavailable because Cloudinary is not configured on the server.');
      } else {
        setPhotoError(getApiErrorMessage(error, 'Profile photo could not be uploaded.'));
      }
    } finally {
      setPhotoUploading(false);
    }
  }

  async function createPrescription(event) {
    event.preventDefault();
    if (!prescriptionDraft.appointmentId || prescriptionSaving) return;
    setPrescriptionSaving(true);
    setActionError('');
    setActionNotice('');
    try {
      const { data } = await withAuthRefresh(() => api.post('/prescriptions', {
        appointmentId: prescriptionDraft.appointmentId,
        diagnosis: prescriptionDraft.diagnosis,
        medicines: [{
          name: prescriptionDraft.name,
          dosage: prescriptionDraft.dosage,
          frequency: prescriptionDraft.frequency,
          duration: prescriptionDraft.duration,
          instructions: prescriptionDraft.instructions || undefined,
        }],
      }));
      setPrescriptions((current) => [data.data.prescription, ...current]);
      setPrescriptionDraft({
        appointmentId: '',
        diagnosis: '',
        name: '',
        dosage: '',
        frequency: '',
        duration: '',
        instructions: '',
      });
      setActionNotice('Prescription saved for the patient.');
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Prescription could not be saved.'));
    } finally {
      setPrescriptionSaving(false);
    }
  }

  async function createAvailability(event) {
    event.preventDefault();
    const firstDate = new Date(`${availabilityForm.startDate}T00:00:00`);
    const weeks = Number(availabilityForm.weeks);
    const duration = Number(availabilityForm.duration);
    const startMinutes = availabilityForm.startTime.split(':').reduce((total, value) => total * 60 + Number(value), 0);
    const endMinutes = availabilityForm.endTime.split(':').reduce((total, value) => total * 60 + Number(value), 0);
    const slotsToCreate = [];
    if (Number.isNaN(firstDate.getTime()) || weeks < 1 || weeks > 8 || duration < 15 || duration > 120 || endMinutes <= startMinutes) {
      setActionError('Choose a valid future date, weekly range, and time window.');
      return;
    }
    for (let offset = 0; offset < weeks * 7; offset += 1) {
      const day = new Date(firstDate);
      day.setDate(day.getDate() + offset);
      if (day.getDay() !== Number(availabilityForm.weekday)) continue;
      for (let minute = startMinutes; minute + duration <= endMinutes; minute += duration) {
        const start = new Date(day);
        start.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
        const end = new Date(start.getTime() + duration * 60_000);
        slotsToCreate.push({ startTime: start.toISOString(), endTime: end.toISOString() });
      }
    }
    if (!slotsToCreate.length || slotsToCreate.length > 50) {
      setActionError('This schedule must create between 1 and 50 slots. Adjust the dates or duration.');
      return;
    }
    setSlotSaving(true);
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.post(`/doctors/${user.id || user._id}/slots`, { slots: slotsToCreate }));
      setActionNotice(`${slotsToCreate.length} date-specific appointment slot(s) added.`);
      await loadDashboard();
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Availability could not be added.'));
    } finally {
      setSlotSaving(false);
    }
  }

  async function saveSlotEdit(event) {
    event.preventDefault();
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.put(`/doctors/slots/${editingSlot._id}`, {
        startTime: new Date(editSlotValues.startTime).toISOString(),
        endTime: new Date(editSlotValues.endTime).toISOString(),
      }));
      setEditingSlot(null);
      setActionNotice('Availability slot updated.');
      await loadDashboard();
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Availability slot could not be updated.'));
    }
  }

  async function deleteSlot(slot) {
    setActionError('');
    setActionNotice('');
    try {
      await withAuthRefresh(() => api.delete(`/doctors/slots/${slot._id}`));
      setSlots((current) => current.filter((entry) => entry._id !== slot._id));
      setActionNotice('Availability slot deleted.');
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Availability slot could not be deleted.'));
    }
  }

  async function handleLogout() {
    try {
      await logout();
      navigate('/', { replace: true });
    } catch {
      setActionError('We could not log you out. Please try again.');
    }
  }

  function renderAppointments(list) {
    if (!list.length) return <EmptyState title="No appointments yet" message="New patient requests will appear here." />;
    return (
      <div className="cs-stack-sm">
        {list.map((appointment) => {
          const patient = appointment.patientId && typeof appointment.patientId === 'object' ? appointment.patientId : null;
          const canAccept = appointment.status === 'booked';
          const canComplete = appointment.status === 'confirmed';
          return (
            <article className="cs-doctor-appt-card" key={appointment._id}>
              <div className="cs-record-row">
                <div>
                  <div className="cs-consent-title-row">
                    <h3 className="cs-title-bold-ink">{fullName(patient) || 'Patient'}</h3>
                    <span className={`cs-pill cs-pill--lg ${statusStyle(appointment.status)}`}>
                      {appointment.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="cs-doctor-appt-text">{dateTime(appointment.bookingDetails?.slotStartTime)}</p>
                  {appointment.reasonForVisit && <p className="cs-doctor-appt-reason">Reason: {appointment.reasonForVisit}</p>}
                  {patient?.phone && <p className="cs-doctor-appt-phone">Phone: {patient.phone}</p>}
                </div>
                <div className="cs-page-actions">
                  {patient && (
                    <button className="btn-secondary cs-btn-md-pad cs-btn-flush" onClick={() => { setSelectedPatientId(patientId(appointment)); setSection('patients'); }} type="button">
                      Patient details
                    </button>
                  )}
                  {canAccept && (
                    <>
                      <button className="btn-primary cs-btn-md-pad cs-btn-flush" disabled={actionId === appointment._id} onClick={() => updateAppointment(appointment, 'confirmed')} type="button">
                        Accept
                      </button>
                      <button className="btn-secondary cs-btn-md-pad cs-btn-flush" disabled={actionId === appointment._id} onClick={() => updateAppointment(appointment, 'cancel')} type="button">
                        Reject
                      </button>
                    </>
                  )}
                  {appointment.status === 'confirmed' && (
                    <button className="btn-secondary cs-btn-md-pad cs-btn-flush" disabled={actionId === appointment._id} onClick={() => updateAppointment(appointment, 'cancel')} type="button">
                      Cancel
                    </button>
                  )}
                  {canComplete && (
                    <button className="btn-primary cs-btn-md-pad cs-btn-flush" disabled={actionId === appointment._id} onClick={() => updateAppointment(appointment, 'completed')} type="button">
                      Mark complete
                    </button>
                  )}
                  {['confirmed', 'completed'].includes(appointment.status) && (
                    <button className="btn-secondary cs-btn-md-pad cs-btn-flush" onClick={() => { setSelectedAppointment(appointment._id); setNotes(appointment.consultationNotes || ''); }} type="button">
                      Consultation notes
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  const appointmentPage = (
    <section>
      <div className="cs-widget-head cs-mb-4">
        <div>
          <h2 className="cs-section-heading-navy">Appointment requests</h2>
          <p className="cs-page-desc">Manage visit status and private consultation notes.</p>
        </div>
        <span className="cs-pill cs-pill--lg cs-tone-teal-dark">{appointments.length} total</span>
      </div>
      {appointmentError ? <ErrorState message={appointmentError} onRetry={loadDashboard} /> : <div className="cs-mt-5">{renderAppointments(appointments)}</div>}
    </section>
  );

  return (
    <div className="cs-portal-root">
      {mobileMenuOpen && (
        <button
          aria-label="Close navigation overlay"
          className="cs-portal-overlay"
          onClick={() => setMobileMenuOpen(false)}
          type="button"
        />
      )}
      <aside className={`cs-sidebar cs-sidebar--narrow${sidebarCollapsed ? ' cs-sidebar--collapsed' : ''}${mobileMenuOpen ? ' cs-sidebar--open' : ''}`}>
        <div className="cs-sidebar-brand-row">
          <button className="cs-sidebar-brand-link" onClick={() => { setSection('overview'); setMobileMenuOpen(false); }} type="button">
            <span className="cs-sidebar-logo"><Stethoscope aria-hidden="true" size={21} /></span>
            {!sidebarCollapsed && <span><span className="cs-sidebar-brand-title">MediMitra</span><span className="cs-sidebar-brand-sub">Doctor Workspace</span></span>}
          </button>
          <button aria-label="Close navigation" className="cs-sidebar-close-btn" onClick={() => setMobileMenuOpen(false)} type="button"><X size={20} /></button>
        </div>
        <nav aria-label="Doctor dashboard" className="cs-sidebar-nav">
          {navigation.slice(0, 6).map(({ id, label, icon: Icon }) => (
            <button
              aria-current={section === id ? 'page' : undefined}
              className={`cs-sidebar-link cs-sidebar-link--logout cs-sidebar-link--roomy${sidebarCollapsed ? ' cs-sidebar-link--collapsed' : ''}${section === id ? ' cs-sidebar-link--active' : ''}`}
              key={id}
              onClick={() => { setSection(id); setMobileMenuOpen(false); }}
              title={sidebarCollapsed ? label : undefined}
              type="button"
            >
              <Icon aria-hidden="true" className="cs-sidebar-link-icon" size={18} />
              {!sidebarCollapsed && <span className="cs-sidebar-link-label">{label}</span>}
            </button>
          ))}
          <Link
            aria-label={sidebarCollapsed ? 'Notifications' : undefined}
            className={`cs-sidebar-link cs-sidebar-link--logout cs-sidebar-link--roomy${sidebarCollapsed ? ' cs-sidebar-link--collapsed' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
            title={sidebarCollapsed ? 'Notifications' : undefined}
            to="/notifications"
          >
            <Bell aria-hidden="true" className="cs-sidebar-link-icon" size={18} />
            {!sidebarCollapsed && <span className="cs-sidebar-link-label">Notifications</span>}
          </Link>
          {navigation.slice(6).map(({ id, label, icon: Icon }) => (
            <button
              aria-current={section === id ? 'page' : undefined}
              className={`cs-sidebar-link cs-sidebar-link--logout cs-sidebar-link--roomy${sidebarCollapsed ? ' cs-sidebar-link--collapsed' : ''}${section === id ? ' cs-sidebar-link--active' : ''}`}
              key={id}
              onClick={() => { setSection(id); setMobileMenuOpen(false); }}
              title={sidebarCollapsed ? label : undefined}
              type="button"
            >
              <Icon aria-hidden="true" className="cs-sidebar-link-icon" size={18} />
              {!sidebarCollapsed && <span className="cs-sidebar-link-label">{label}</span>}
            </button>
          ))}
          <button
            className={`cs-sidebar-link cs-sidebar-link--logout cs-sidebar-link--roomy${sidebarCollapsed ? ' cs-sidebar-link--collapsed' : ''}`}
            onClick={handleLogout}
            title={sidebarCollapsed ? 'Log out' : undefined}
            type="button"
          >
            <LogOut aria-hidden="true" className="cs-sidebar-link-icon" size={18} />
            {!sidebarCollapsed && <span>Log out</span>}
          </button>
        </nav>
        <button
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="cs-sidebar-collapse-btn"
          onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          type="button"
        >
          {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </aside>

      <div className={`cs-portal-content-wrap cs-portal-content-wrap--narrow${sidebarCollapsed ? ' cs-portal-content-wrap--collapsed' : ''}`}>
        <header className="cs-portal-header">
          <div className="cs-portal-header-left">
            <button aria-label="Open navigation" className="cs-portal-menu-btn" onClick={() => setMobileMenuOpen(true)} type="button"><Menu size={20} /></button>
            <div className="cs-portal-heading-wrap">
              <p className="cs-portal-welcome">Welcome back, Dr. {fullName(user)}</p>
              <p className="cs-portal-subline">{currentDate} <span aria-hidden="true">·</span> {profile?.specialty || 'MediMitra Doctor Workspace'}</p>
            </div>
          </div>
          <div className="cs-portal-header-right">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <Link aria-label="Notifications" className="cs-portal-bell" to="/notifications">
              <Bell aria-hidden="true" size={18} />
            </Link>
            <div className="cs-portal-profile-wrap">
              <button
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="Open doctor profile menu"
                className="cs-portal-profile-btn"
                onClick={() => setProfileMenuOpen((open) => !open)}
                type="button"
              >
                <span className="cs-portal-avatar">
                  {profile?.profileImage && !headerImageError ? (
                    <img
                      alt={`Dr. ${fullName(user)}`}
                      className="cs-portal-avatar-img"
                      onError={() => setHeaderImageError(true)}
                      src={profile.profileImage}
                    />
                  ) : (
                    fullName(user).split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()
                  )}
                </span>
                <span className="cs-portal-profile-name">{fullName(user)}</span>
                <ChevronDown aria-hidden="true" size={15} />
              </button>
              {profileMenuOpen && (
                <div className="cs-portal-dropdown cs-portal-dropdown--narrow" role="menu">
                  <div className="cs-portal-dropdown-head">
                    <p className="cs-portal-dropdown-name">Dr. {fullName(user)}</p>
                    <p className="cs-portal-dropdown-role">{profile?.specialty || 'Doctor account'}</p>
                  </div>
                  <button className="cs-portal-dropdown-btn cs-portal-dropdown-btn--first" onClick={() => { setSection('profile'); setProfileMenuOpen(false); }} role="menuitem" type="button">My dashboard profile</button>
                  <Link className="cs-portal-dropdown-link" onClick={() => setProfileMenuOpen(false)} role="menuitem" to="/profile">Account settings</Link>
                  <button className="cs-portal-dropdown-logout" onClick={() => { setProfileMenuOpen(false); handleLogout(); }} role="menuitem" type="button">Log out</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="cs-portal-main">
          <div className="cs-portal-intro">
            <p className="cs-page-kicker">{navigation.find(({ id }) => id === section)?.label}</p>
            <p className="cs-page-desc">{sectionDescription}</p>
          </div>
          {actionError && <p className="cs-error-inline cs-mb-5" role="alert">{actionError}</p>}
          {actionNotice && <p className="cs-notice-inline cs-mb-5" role="status">{actionNotice}</p>}
          {loading ? <LoadingState label="Loading your practice data" /> : (
            <>
          {section === 'overview' && (
            <>
              {appointmentError ? <ErrorState message={appointmentError} onRetry={loadDashboard} /> : (
                <>
                  <section aria-label="Practice statistics" className="cs-stat-grid-4">
                    {[
                      { label: "Today's appointments", value: todaySchedule.length, description: 'Visits scheduled for today', icon: CalendarDays, tone: 'cs-tone-teal', target: 'appointments' },
                      { label: 'Total patients', value: patients.length, description: 'Patients associated with your appointments', icon: Users, tone: 'cs-tone-blue', target: 'patients' },
                      { label: 'Pending requests', value: pendingCount, description: 'Appointments awaiting your response', icon: Clock3, tone: 'cs-tone-amber', target: 'appointments' },
                      { label: 'Completed consultations', value: completedCount, description: 'Completed appointments in your schedule', icon: Check, tone: 'cs-tone-indigo', target: 'appointments' },
                    ].map(({ label, value, description, icon: Icon, tone, target }) => (
                      <button className="cs-stat-card" key={label} onClick={() => setSection(target)} type="button">
                        <div className="cs-stat-card-top">
                          <span className={`cs-stat-tile ${tone}`}><Icon aria-hidden="true" size={20} /></span>
                          <span className="cs-stat-arrow"><ArrowRight aria-hidden="true" size={18} /></span>
                        </div>
                        <p className="cs-stat-label">{label}</p>
                        <p className="cs-stat-value">{value}</p>
                        <p className="cs-stat-desc">{description}</p>
                      </button>
                    ))}
                  </section>

                  {profileError && <p className="cs-notice-amber cs-mt-5" role="status">{profileError} Contact an administrator to finish setting up your doctor profile.</p>}
                  {user?.isVerified === false && <p className="cs-notice-amber cs-notice-amber--flex cs-mt-4" role="status"><ShieldCheck aria-hidden="true" size={17} /> Profile verification is pending administrator approval.</p>}

                  <section aria-label="Appointment analytics" className="cs-split-2 cs-mt-6">
                    <article className="cs-panel-sm cs-min-w-0">
                      <div className="cs-flex-between-start">
                        <div>
                          <h2 className="cs-card-title-navy">Appointment Trends</h2>
                          <p className="cs-subcopy-xs">Based on your appointment schedule</p>
                        </div>
                        <select aria-label="Appointment trend period" className="cs-doctor-select" onChange={(event) => setAppointmentTrendRange(event.target.value)} value={appointmentTrendRange}>
                          <option value="daily">Daily · 7 days</option>
                          <option value="weekly">Weekly · 8 weeks</option>
                          <option value="monthly">Monthly · 6 months</option>
                        </select>
                      </div>
                      {!appointmentTrendData.some((point) => point.appointments > 0) ? (
                        <div className="cs-chart-empty">
                          No appointments in this period.
                        </div>
                      ) : (
                        <div aria-label="Line chart of appointments over time" className="cs-chart-wrap-64">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={appointmentTrendData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                              <CartesianGrid stroke="#eef2f6" vertical={false} />
                              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                              <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                              <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0', boxShadow: '0 12px 30px rgba(15,42,67,.1)' }} formatter={(value) => [value, 'Appointments']} />
                              <Line activeDot={{ r: 5 }} dataKey="appointments" dot={{ r: 3, fill: '#0f766e' }} name="Appointments" stroke="#0f766e" strokeWidth={2.5} type="monotone" />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </article>

                    <article className="cs-panel-sm cs-min-w-0">
                      <div>
                        <h2 className="cs-card-title-navy">Appointment Status</h2>
                        <p className="cs-subcopy-xs">Current distribution of your appointments</p>
                      </div>
                      {appointments.length === 0 ? (
                        <div className="cs-chart-empty">No appointment status data.</div>
                      ) : (
                        <div className="cs-doctor-donut-layout">
                          <div aria-label="Donut chart of appointment statuses" className="cs-doctor-donut-chart">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie data={appointmentStatusData} dataKey="value" innerRadius="60%" nameKey="name" outerRadius="82%" paddingAngle={2}>
                                  {appointmentStatusData.map((item, index) => <Cell fill={appointmentStatusColors[index]} key={item.name} />)}
                                </Pie>
                                <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0' }} />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                          <ul className="cs-doctor-donut-legend">
                            {appointmentStatusData.map((item, index) => (
                              <li className="cs-doctor-donut-row" key={item.name}>
                                <span className="cs-doctor-donut-label"><span className="cs-doctor-donut-dot" style={{ background: appointmentStatusColors[index] }} />{item.name}</span>
                                <strong className="cs-doctor-donut-val">{item.value}</strong>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </article>

                    <article className="cs-panel-sm cs-min-w-0 cs-col-span-full-xl">
                      <div>
                        <h2 className="cs-card-title-navy">Consultation Activity</h2>
                        <p className="cs-subcopy-xs">Completed consultations over the selected period</p>
                      </div>
                      {!appointmentTrendData.some((point) => point.completed > 0) ? (
                        <div className="cs-chart-empty cs-chart-empty--sm">No completed consultations in this period.</div>
                      ) : (
                        <div aria-label="Bar chart of completed consultations" className="cs-chart-wrap-56">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={appointmentTrendData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                              <CartesianGrid stroke="#eef2f6" vertical={false} />
                              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                              <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                              <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0' }} formatter={(value) => [value, 'Completed']} />
                              <Bar dataKey="completed" fill="#2563eb" name="Completed consultations" radius={[5, 5, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </article>
                  </section>

                  <section className="cs-doctor-schedule-split">
                    <article className="cs-panel-sm cs-min-w-0">
                      <div className="cs-widget-head">
                        <div>
                          <h2 className="cs-card-title-navy">Today’s Schedule</h2>
                          <p className="cs-subcopy-xs">{todaySchedule.length} appointment(s) scheduled today</p>
                        </div>
                        <button className="quiet-link cs-lab-report-link" onClick={() => setSection('appointments')} type="button">View all <ArrowRight aria-hidden="true" size={15} /></button>
                      </div>
                      {todaySchedule.length === 0 ? (
                        <div className="cs-mt-4"><EmptyState title="No appointments today" message="Your upcoming schedule will appear here when visits are booked." /></div>
                      ) : (
                        <>
                          <div className="cs-doctor-table-wrap">
                            <table className="cs-doctor-table">
                              <thead><tr><th>Patient</th><th>Time</th><th>Type</th><th>Status</th><th></th></tr></thead>
                              <tbody>
                                {todaySchedule.slice(0, 6).map((appointment) => (
                                  <tr key={appointment._id}>
                                    <td className="cs-doctor-td-patient">{fullName(appointment.patientId)}</td>
                                    <td>{new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(appointment.bookingDetails?.slotStartTime))}</td>
                                    <td>{appointment.bookingDetails?.appointmentType || 'Consultation'}</td>
                                    <td><span className={`cs-pill cs-pill--lg ${statusStyle(appointment.status)}`}>{appointment.status.replace('_', ' ')}</span></td>
                                    <td className="cs-doctor-td-action"><button aria-label={`View details for ${fullName(appointment.patientId)}`} className="cs-doctor-table-action-btn" onClick={() => setAppointmentDetails(appointment)} type="button">Details</button></td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div className="cs-doctor-mobile-cards">
                            {todaySchedule.slice(0, 6).map((appointment) => (
                              <article className="cs-doctor-mobile-card" key={appointment._id}>
                                <div className="cs-doctor-mobile-top">
                                  <div className="cs-min-w-0">
                                    <p className="cs-doctor-mobile-name">{fullName(appointment.patientId)}</p>
                                    <p className="cs-doctor-mobile-meta">{new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(appointment.bookingDetails?.slotStartTime))} · {appointment.bookingDetails?.appointmentType || 'Consultation'}</p>
                                  </div>
                                  <span className={`cs-pill cs-pill--xs cs-shrink-0 ${statusStyle(appointment.status)}`}>{appointment.status.replace('_', ' ')}</span>
                                </div>
                                <button className="cs-doctor-mobile-btn" onClick={() => setAppointmentDetails(appointment)} type="button">View details</button>
                              </article>
                            ))}
                          </div>
                        </>
                      )}
                    </article>

                    <article className="cs-panel-sm cs-min-w-0">
                      <div className="cs-widget-head">
                        <div>
                          <h2 className="cs-card-title-navy">Recent Patients</h2>
                          <p className="cs-subcopy-xs">Patients associated with your appointments</p>
                        </div>
                        <Users aria-hidden="true" className="cs-lab-icon-teal" size={18} />
                      </div>
                      {recentPatients.length === 0 ? (
                        <div className="cs-mt-4"><EmptyState title="No associated patients" message="Patient details will appear after an appointment is booked with you." /></div>
                      ) : (
                        <div className="cs-doctor-recent-list">
                          {recentPatients.map(({ id, patient, lastAppointment, nextAppointment }) => (
                            <div className="cs-doctor-recent-row" key={id}>
                              <div className="cs-min-w-0">
                                <p className="cs-doctor-recent-name">{fullName(patient)}</p>
                                <p className="cs-doctor-recent-sub">Last: {lastAppointment ? dateTime(lastAppointment.bookingDetails?.slotStartTime) : 'No previous visit'}</p>
                                {nextAppointment && <p className="cs-doctor-recent-next">Next: {dateTime(nextAppointment.bookingDetails?.slotStartTime)}</p>}
                              </div>
                              <button className="cs-doctor-view-profile-btn" onClick={() => { setSelectedPatientId(id); setSection('patients'); }} type="button">View profile</button>
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  </section>

                  <section aria-label="Quick actions" className="cs-stat-grid-4 cs-mt-6">
                    {[
                      { label: 'View appointments', description: 'Review and manage visit requests', icon: CalendarDays, target: 'appointments' },
                      { label: 'Manage availability', description: 'Create or update appointment slots', icon: Clock3, target: 'availability' },
                      { label: 'Create prescription', description: 'Write for a completed consultation', icon: FileText, target: 'prescriptions' },
                      { label: 'Shared medical records', description: 'Review patient-authorized records', icon: ShieldCheck, target: 'records' },
                    ].map(({ label, description, icon: Icon, target }) => (
                      <button className="cs-quick-action-card" key={target} onClick={() => setSection(target)} type="button">
                        <span className="cs-quick-action-icon"><Icon aria-hidden="true" size={18} /></span>
                        <span className="cs-quick-action-body"><span className="cs-quick-action-title">{label}</span><span className="cs-quick-action-desc">{description}</span></span>
                        <ArrowRight aria-hidden="true" className="cs-quick-action-arrow" size={16} />
                      </button>
                    ))}
                  </section>
                </>
              )}
            </>
          )}

          {section === 'appointments' && appointmentPage}

          {section === 'patients' && (
            <section className="cs-doctor-patients-grid">
              {appointmentError && <ErrorState message={appointmentError} onRetry={loadDashboard} />}
              {!appointmentError && patients.length === 0 && <div className="cs-col-span-full-xl"><EmptyState title="No associated patients" message="Patient details will appear after an appointment is booked with you." /></div>}
              {!appointmentError && patients.length > 0 && (
                <>
                  <article className="cs-panel-sm">
                    <div className="cs-mb-3">
                      <h2 className="cs-card-title-navy">Patients linked to your schedule</h2>
                      <p className="cs-subcopy-xs">Only patients with appointments assigned to you are listed.</p>
                    </div>
                    <div className="cs-stack-xs">
                    {patients.map(({ id, patient }) => (
                      <button className={`cs-patient-pick-btn${selectedPatientId === id ? ' cs-patient-pick-btn--active' : ''}`} key={id} onClick={() => setSelectedPatientId(id)} type="button">
                        <span className="cs-patient-avatar">{fullName(patient).split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span>
                        <span className="cs-min-w-0 cs-flex-1"><span className="cs-patient-pick-name">{fullName(patient)}</span><span className="cs-patient-pick-email">{patient.email || 'Contact details unavailable'}</span></span>
                        <ArrowRight aria-hidden="true" className="cs-quick-action-arrow" size={16} />
                      </button>
                    ))}
                    </div>
                  </article>
                  <article className="cs-panel-sm">
                    <h2 className="cs-card-title-navy">Patient profile</h2>
                    <p className="cs-subcopy-xs">Appointment-related details only.</p>
                  {selectedPatient ? (
                    <article className="cs-patient-profile-box">
                      <h3 className="cs-title-bold-ink">{fullName(selectedPatient.patient)}</h3>
                      <dl className="cs-patient-dl">
                        <div><dt className="cs-patient-dt">Email</dt><dd className="cs-patient-dd cs-patient-dd--break">{selectedPatient.patient.email || 'Not provided'}</dd></div>
                        <div><dt className="cs-patient-dt">Phone</dt><dd className="cs-patient-dd">{selectedPatient.patient.phone || 'Not provided'}</dd></div>
                        <div><dt className="cs-patient-dt">Appointments with you</dt><dd className="cs-patient-dd">{appointments.filter((appointment) => patientId(appointment) === selectedPatient.id).length}</dd></div>
                      </dl>
                      <p className="cs-patient-consent-note">Other medical history and reports are not included here. Patients must grant record-specific consent before report access.</p>
                    </article>
                  ) : <div className="cs-patient-profile-empty">Select a patient to view appointment-related details.</div>}
                  </article>
                </>
              )}
            </section>
          )}

          {section === 'availability' && (
            <section>
              {profileError ? <p className="cs-notice-amber cs-mt-4">A doctor profile and associated provider are required before you can publish availability.</p> : (
                <form className="cs-panel-sm" onSubmit={createAvailability}>
                  <div className="cs-mb-5">
                    <h2 className="cs-card-title-navy">Publish weekly availability</h2>
                    <p className="cs-page-desc">Create date-specific slots. This does not create an indefinite recurring schedule.</p>
                  </div>
                  <div className="cs-doctor-avail-grid">
                    <label className="cs-form-label">Weekday
                      <select className="form-control cs-form-control-mt" onChange={(event) => setAvailabilityForm((current) => ({ ...current, weekday: event.target.value }))} value={availabilityForm.weekday}>
                        {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((day, index) => <option key={day} value={index}>{day}</option>)}
                      </select>
                    </label>
                    <label className="cs-form-label">First date
                      <input className="form-control cs-form-control-mt" min={dateInputValue(now)} onChange={(event) => setAvailabilityForm((current) => ({ ...current, startDate: event.target.value }))} required type="date" value={availabilityForm.startDate} />
                    </label>
                    <label className="cs-form-label">Repeat for (weeks)
                      <input className="form-control cs-form-control-mt" max="8" min="1" onChange={(event) => setAvailabilityForm((current) => ({ ...current, weeks: event.target.value }))} type="number" value={availabilityForm.weeks} />
                    </label>
                    <label className="cs-form-label">Start time
                      <input className="form-control cs-form-control-mt" onChange={(event) => setAvailabilityForm((current) => ({ ...current, startTime: event.target.value }))} required type="time" value={availabilityForm.startTime} />
                    </label>
                    <label className="cs-form-label">End time
                      <input className="form-control cs-form-control-mt" onChange={(event) => setAvailabilityForm((current) => ({ ...current, endTime: event.target.value }))} required type="time" value={availabilityForm.endTime} />
                    </label>
                    <label className="cs-form-label">Appointment length
                      <select className="form-control cs-form-control-mt" onChange={(event) => setAvailabilityForm((current) => ({ ...current, duration: event.target.value }))} value={availabilityForm.duration}>
                        {[15, 20, 30, 45, 60, 90, 120].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
                      </select>
                    </label>
                  </div>
                  <button className="btn-primary cs-mt-4" disabled={slotSaving || !profile} type="submit"><Plus size={16} /> {slotSaving ? 'Adding slots…' : 'Add availability'}</button>
                </form>
              )}
              <article className="cs-panel-sm cs-mt-5">
                <div className="cs-widget-head cs-mb-4">
                  <div><h2 className="cs-card-title-navy">Your appointment slots</h2><p className="cs-subcopy-xs">Update or remove unbooked future slots.</p></div>
                  <Clock3 aria-hidden="true" className="cs-lab-icon-teal" size={18} />
                </div>
                {slotError && <ErrorState message={slotError} onRetry={loadDashboard} />}
                {!slotError && slots.length === 0 && <EmptyState title="No slots found" message="Add availability to make appointment times available." />}
                {!slotError && slots.length > 0 && (
                  <div className="cs-stack-xs">
                    {slots.map((slot) => (
                      <div className="cs-slot-row" key={slot._id}>
                        <div>
                          <p className="cs-slot-time">{dateTime(slot.startTime)} – {new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(slot.endTime))}</p>
                          <p className="cs-slot-status">{slot.isBooked ? 'Booked' : 'Available'}</p>
                        </div>
                        {!slot.isBooked && Date.parse(slot.startTime) > now && (
                          <div className="cs-page-actions">
                            <button className="btn-secondary cs-btn-md-pad cs-btn-flush" onClick={() => { setEditingSlot(slot); setEditSlotValues({ startTime: localDateTimeValue(slot.startTime), endTime: localDateTimeValue(slot.endTime) }); }} type="button">Edit</button>
                            <button aria-label="Delete availability slot" className="btn-secondary cs-btn-md-pad cs-btn-flush cs-btn-danger-outline" onClick={() => deleteSlot(slot)} type="button"><Trash2 size={15} /> Delete</button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            </section>
          )}

          {section === 'prescriptions' && (
            <section className="cs-stack-md">
              <form className="cs-panel-sm" onSubmit={createPrescription}>
                <div className="cs-mb-5">
                  <h2 className="cs-card-title-navy">Create prescription</h2>
                  <p className="cs-page-desc">Prescriptions are available for completed consultations.</p>
                </div>
                <div className="cs-doctor-form-grid-2">
                  <label className="cs-form-label">Completed appointment
                    <select className="form-control cs-form-control-mt" onChange={(event) => setPrescriptionDraft((current) => ({ ...current, appointmentId: event.target.value }))} required value={prescriptionDraft.appointmentId}>
                      <option value="">Choose an appointment</option>
                      {appointments.filter((appointment) => appointment.status === 'completed' && !prescriptions.some((prescription) => prescription.appointmentId?._id === appointment._id || prescription.appointmentId === appointment._id)).map((appointment) => (
                        <option key={appointment._id} value={appointment._id}>
                          {fullName(appointment.patientId)} · {dateTime(appointment.bookingDetails?.slotStartTime)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="cs-form-label cs-col-span-full-sm">Diagnosis
                    <textarea className="form-control cs-form-control-mt cs-textarea-sm" maxLength={1000} onChange={(event) => setPrescriptionDraft((current) => ({ ...current, diagnosis: event.target.value }))} required value={prescriptionDraft.diagnosis} />
                  </label>
                  {[
                    ['name', 'Medicine name'],
                    ['dosage', 'Dosage'],
                    ['frequency', 'Frequency'],
                    ['duration', 'Duration'],
                  ].map(([field, label]) => (
                    <label className="cs-form-label" key={field}>{label}
                      <input className="form-control cs-form-control-mt" maxLength={120} onChange={(event) => setPrescriptionDraft((current) => ({ ...current, [field]: event.target.value }))} required value={prescriptionDraft[field]} />
                    </label>
                  ))}
                  <label className="cs-form-label cs-col-span-full-sm">Instructions (optional)
                    <textarea className="form-control cs-form-control-mt cs-textarea-sm" maxLength={500} onChange={(event) => setPrescriptionDraft((current) => ({ ...current, instructions: event.target.value }))} value={prescriptionDraft.instructions} />
                  </label>
                </div>
                <button className="btn-primary cs-mt-4" disabled={prescriptionSaving || !prescriptionDraft.appointmentId} type="submit">{prescriptionSaving ? 'Saving…' : 'Save prescription'}</button>
              </form>
              <article className="cs-panel-sm">
                <div className="cs-widget-head cs-mb-4"><div><h2 className="cs-card-title-navy">Previously issued</h2><p className="cs-subcopy-xs">Prescriptions created during your consultations.</p></div><FileText aria-hidden="true" className="cs-lab-icon-teal" size={18} /></div>
                {prescriptions.length === 0 ? <EmptyState title="No prescriptions yet" message="Prescriptions you create for completed consultations will appear here." /> : (
                <div className="cs-stack-sm">
                  {prescriptions.map((prescription) => (
                    <article className="cs-doctor-rx-card" key={prescription._id}>
                      <p className="cs-title-semibold-ink">{fullName(prescription.patientId)} · {dateTime(prescription.issuedAt)}</p>
                      <p className="cs-record-diag"><span className="cs-fw-semibold">Diagnosis:</span> {prescription.diagnosis}</p>
                      <ul className="cs-doctor-rx-meds">
                        {prescription.medicines.map((medicine) => <li key={`${medicine.name}-${medicine.dosage}`}><span className="cs-doctor-rx-med-name">{medicine.name}</span> · {medicine.dosage} · {medicine.frequency} · {medicine.duration}{medicine.instructions ? ` · ${medicine.instructions}` : ''}</li>)}
                      </ul>
                    </article>
                  ))}
                </div>
              )}
              </article>
            </section>
          )}

          {section === 'records' && (
            <section>
              <div className="cs-flex-between-start">
                <div>
                  <p className="eyebrow">Patient-authorized access</p>
                  <h1 className="cs-doctor-shared-h1">Shared Medical Records</h1>
                  <p className="cs-doctor-shared-desc">
                    Only records a patient shared specifically with you appear here. Access is checked again whenever you preview a report.
                  </p>
                </div>
                <button
                  className="btn-secondary cs-self-start"
                  disabled={sharedRecordsLoading}
                  onClick={() => {
                    setSharedRecordsLoading(true);
                    setSharedRecordsReloadKey((key) => key + 1);
                  }}
                  type="button"
                >
                  <RefreshCw aria-hidden="true" size={16} /> Refresh
                </button>
              </div>

              <aside className="cs-info-callout cs-mt-5" role="note">
                <span className="cs-info-callout-icon"><Info aria-hidden="true" size={18} /></span>
                <div className="cs-info-callout-body">
                  <p>Patient records are not browsable from this dashboard. Record access must be explicitly granted by the patient for a specific record and recipient.</p>
                  <p>Lab report previews require a published report and active, record-specific patient consent. No records are shown without that consent workflow.</p>
                </div>
              </aside>

              {sharedRecordActionError && <p className="cs-error-inline cs-mt-4" role="alert">{sharedRecordActionError}</p>}
              {sharedRecordsLoading ? (
                <div className="cs-mt-5"><LoadingState label="Loading patient-shared records" /></div>
              ) : sharedRecordsError ? (
                <div className="cs-mt-5">
                  <ErrorState
                    message={sharedRecordsError}
                    onRetry={() => {
                      setSharedRecordsLoading(true);
                      setSharedRecordsReloadKey((key) => key + 1);
                    }}
                  />
                </div>
              ) : sharedRecords.length === 0 ? (
                <div className="cs-mt-5">
                  <EmptyState
                    title="No shared medical records"
                    message="No patients have shared medical records with you yet."
                  />
                </div>
              ) : (
                <div className="cs-stack-sm cs-mt-5">
                  {sharedRecords.map((record) => {
                    const active = record.status === 'active';
                    const statusLabel = {
                      active: 'Active consent',
                      expired: 'Access expired',
                      revoked: 'Access revoked',
                      unpublished: 'Report not yet available',
                    }[record.status] || 'Access unavailable';
                    const recordTypeLabel = record.recordTypeLabel
                      || (record.recordType === 'LabReport' ? 'Lab report' : 'Appointment');

                    return (
                      <article className="cs-panel-sm" key={record.consentId}>
                        <div className="cs-record-row">
                          <div className="cs-min-w-0">
                            {active ? (
                              <>
                                <h2 className="cs-title-bold-ink">{record.recordName}</h2>
                                <p className="cs-copy-slate">
                                  {record.patientName} <span aria-hidden="true">·</span> {recordTypeLabel}
                                </p>
                              </>
                            ) : (
                              <h2 className="cs-title-bold-ink">{recordTypeLabel} access</h2>
                            )}
                            <dl className="cs-shared-record-dl">
                              <div>
                                <dt className="cs-shared-record-dt">Shared</dt>
                                <dd className="cs-shared-record-dd">{dateTime(record.sharedAt)}</dd>
                              </div>
                              <div>
                                <dt className="cs-shared-record-dt">Consent expiry</dt>
                                <dd className="cs-shared-record-dd">{dateTime(record.expiresAt)}</dd>
                              </div>
                              {active && record.appointment && (
                                <div>
                                  <dt className="cs-shared-record-dt">Appointment</dt>
                                  <dd className="cs-shared-record-dd cs-caps">
                                    {record.appointment.status.replaceAll('_', ' ')} · {dateTime(record.appointment.date)}
                                  </dd>
                                </div>
                              )}
                            </dl>
                            <p className={`cs-pill cs-pill--lg cs-mt-3 ${
                              active ? 'cs-tone-emerald' : 'cs-tone-amber-900'
                            }`} role="status">
                              {statusLabel}
                            </p>
                          </div>
                          {active && (
                            <div className="cs-page-actions cs-shrink-0">
                              {record.recordType === 'Appointment' ? (
                                <button
                                  className="btn-secondary"
                                  disabled={sharedRecordActionId === record.recordId}
                                  onClick={() => viewSharedAppointment(record)}
                                  type="button"
                                >
                                  <Eye aria-hidden="true" size={16} />
                                  {sharedRecordActionId === record.recordId ? 'Loading…' : 'View record'}
                                </button>
                              ) : (
                                <>
                                  <button
                                    className="btn-primary"
                                    disabled={sharedRecordActionId === record.recordId}
                                    onClick={() => previewSharedReport(record)}
                                    type="button"
                                  >
                                    <Eye aria-hidden="true" size={16} />
                                    Preview report
                                  </button>
                                  <button
                                    className="btn-secondary"
                                    disabled={sharedRecordActionId === record.recordId}
                                    onClick={() => downloadSharedReport(record)}
                                    type="button"
                                  >
                                    <Download aria-hidden="true" size={16} />
                                    {sharedRecordActionId === record.recordId ? 'Downloading…' : 'Download PDF'}
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {sharedAppointmentDetails && (
                <div className="cs-modal-overlay" onClick={() => setSharedAppointmentDetails(null)}>
                  <section
                    aria-labelledby="shared-appointment-title"
                    aria-modal="true"
                    className="cs-modal-card cs-modal-card--xl"
                    onClick={(event) => event.stopPropagation()}
                    role="dialog"
                  >
                    <div className="cs-modal-head--plain">
                      <div>
                        <p className="eyebrow">Patient-authorized record</p>
                        <h2 className="cs-doctor-modal-h2" id="shared-appointment-title">Appointment record</h2>
                      </div>
                      <button aria-label="Close appointment record" className="cs-modal-close" onClick={() => setSharedAppointmentDetails(null)} type="button">
                        <X aria-hidden="true" size={18} />
                      </button>
                    </div>
                    <dl className="cs-modal-dl">
                      <div>
                        <dt>Patient</dt>
                        <dd>{fullName(sharedAppointmentDetails.patientId)}</dd>
                      </div>
                      <div>
                        <dt>Appointment</dt>
                        <dd className="cs-modal-dd-strong">
                          {sharedAppointmentDetails.status.replaceAll('_', ' ')} · {dateTime(sharedAppointmentDetails.bookingDetails?.slotStartTime)}
                        </dd>
                      </div>
                      <div>
                        <dt>Reason for visit</dt>
                        <dd className="cs-modal-note-box">{sharedAppointmentDetails.reasonForVisit || 'No reason was provided.'}</dd>
                      </div>
                    </dl>
                  </section>
                </div>
              )}
            </section>
          )}

          {section === 'clinics' && <DoctorClinicsSection onProvidersUpdated={refreshDoctorProfile} />}
          {section === 'profile' && (
            <section>
              {profileError ? <ErrorState message={profileError} onRetry={loadDashboard} /> : profileForm ? (
                <form className="cs-panel-sm" onSubmit={saveProfile}>
                  <div className="cs-mb-5">
                    <h2 className="cs-card-title-navy">Professional profile</h2>
                    <p className="cs-page-desc">
                      Manage your doctor details and clinic/hospital information. Profile verification and clinic verification are reviewed separately by an administrator.
                    </p>
                  </div>
                  {!profile && (
                    <p className="cs-notice-amber cs-mb-4">
                      Submit your professional and clinic/hospital details for administrator review.
                    </p>
                  )}
                  <div className="cs-doctor-photo-row">
                    {displayedPhotoUrl ? (
                      <button
                        aria-label="View enlarged profile photo"
                        className="cs-doctor-photo-preview cs-doctor-photo-preview--clickable"
                        onClick={() => setPhotoPreviewOpen(true)}
                        type="button"
                      >
                        <img
                          alt={previewUrl ? 'Selected profile preview' : `Dr. ${fullName(user)}`}
                          className="cs-doctor-photo-img"
                          onError={() => {
                            if (!previewUrl) setProfileImageError(true);
                            setPhotoPreviewOpen(false);
                          }}
                          src={displayedPhotoUrl}
                        />
                      </button>
                    ) : (
                      <div className="cs-doctor-photo-preview">
                        <Stethoscope aria-hidden="true" size={26} />
                      </div>
                    )}
                    <div className="cs-doctor-photo-controls">
                      <label className="cs-form-label" htmlFor="doctor-profile-photo">
                        Profile photo <span className="cs-field-optional">(JPEG, PNG, or WebP, max 2 MB)</span>
                      </label>
                      <input
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={photoUploading || profileSaving}
                        id="doctor-profile-photo"
                        onChange={handlePhotoSelect}
                        ref={photoInputRef}
                        type="file"
                      />
                      <div className="cs-doctor-photo-actions">
                        <button
                          className="btn-secondary cs-btn-md-pad cs-btn-flush"
                          disabled={photoUploading || profileSaving}
                          onClick={() => photoInputRef.current?.click()}
                          type="button"
                        >
                          {selectedPhotoFile ? 'Change selection' : 'Choose photo'}
                        </button>
                        {profile && (
                          <button
                            className="btn-primary cs-btn-md-pad cs-btn-flush"
                            disabled={!selectedPhotoFile || photoUploading}
                            onClick={uploadProfilePhoto}
                            type="button"
                          >
                            {photoUploading ? 'Uploading…' : profile.profileImage ? 'Update photo' : 'Upload photo'}
                          </button>
                        )}
                        {selectedPhotoFile && !photoUploading && !profileSaving && (
                          <button
                            className="btn-secondary cs-btn-md-pad cs-btn-flush"
                            onClick={clearSelectedPhoto}
                            type="button"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                      {selectedPhotoFile && (
                        <p className="cs-subcopy-xs">Selected: {selectedPhotoFile.name}</p>
                      )}
                      {!profile && (
                        <p className="cs-subcopy-xs">
                          {selectedPhotoFile
                            ? 'Your selected photo will be uploaded automatically when you submit your profile for review.'
                            : 'You can choose a photo now and it will upload when you submit your profile.'}
                        </p>
                      )}
                      {photoError && <p className="cs-error-inline" role="alert">{photoError}</p>}
                      {photoNotice && <p className="cs-notice-inline" role="status">{photoNotice}</p>}
                    </div>
                  </div>
                  <div className="cs-doctor-form-grid-2">
                    {[
                      ['firstName', 'First name'], ['lastName', 'Last name'], ['phone', 'Phone'],
                      ['specialty', 'Specialization'], ['qualifications', 'Qualifications (comma separated)'],
                      ['experience', 'Experience (years)'], ['consultationFee', 'Consultation fee'],
                      ['languages', 'Languages (comma separated)'],
                    ].map(([field, label]) => (
                      <label className="cs-form-label" key={field}>{label}
                        <input className="form-control cs-form-control-mt" maxLength={field === 'qualifications' || field === 'languages' ? 1000 : 100} onChange={(event) => setProfileForm((current) => ({ ...current, [field]: event.target.value }))} required={['firstName', 'lastName', 'specialty'].includes(field)} type={['experience', 'consultationFee'].includes(field) ? 'number' : 'text'} value={profileForm[field]} />
                      </label>
                    ))}
                    <label className="cs-form-label">Clinic / hospital name
                      <input
                        className={`form-control cs-form-control-mt${isSharedReadOnlyClinic ? ' cs-input-readonly' : ''}`}
                        maxLength={100}
                        onChange={(event) => setProfileForm((current) => ({ ...current, clinicName: event.target.value }))}
                        placeholder="e.g., MediMitra Heart Clinic"
                        readOnly={isSharedReadOnlyClinic}
                        required={!isSharedReadOnlyClinic}
                        type="text"
                        value={profileForm.clinicName}
                      />
                    </label>
                    <label className="cs-form-label">Clinic / hospital address
                      <input
                        className={`form-control cs-form-control-mt${isSharedReadOnlyClinic ? ' cs-input-readonly' : ''}`}
                        maxLength={200}
                        onChange={(event) => setProfileForm((current) => ({ ...current, clinicAddress: event.target.value }))}
                        placeholder="Building, street name, landmark"
                        readOnly={isSharedReadOnlyClinic}
                        required={!isSharedReadOnlyClinic}
                        type="text"
                        value={profileForm.clinicAddress}
                      />
                    </label>
                    <label className="cs-form-label">City
                      <input
                        className={`form-control cs-form-control-mt${isSharedReadOnlyClinic ? ' cs-input-readonly' : ''}`}
                        maxLength={80}
                        onChange={(event) => setProfileForm((current) => ({ ...current, clinicCity: event.target.value }))}
                        placeholder="e.g., Pune"
                        readOnly={isSharedReadOnlyClinic}
                        required={!isSharedReadOnlyClinic}
                        type="text"
                        value={profileForm.clinicCity}
                      />
                    </label>
                    <label className="cs-form-label">State
                      <input
                        className={`form-control cs-form-control-mt${isSharedReadOnlyClinic ? ' cs-input-readonly' : ''}`}
                        maxLength={80}
                        onChange={(event) => setProfileForm((current) => ({ ...current, clinicState: event.target.value }))}
                        placeholder="e.g., Maharashtra"
                        readOnly={isSharedReadOnlyClinic}
                        required={!isSharedReadOnlyClinic}
                        type="text"
                        value={profileForm.clinicState}
                      />
                    </label>
                    {isSharedReadOnlyClinic && (
                      <p className="cs-subcopy-xs cs-col-span-full-sm">
                        This clinic/hospital is administrator-managed or shared and cannot be edited here. You can submit your own clinic under My Clinics &amp; Hospitals.
                      </p>
                    )}
                    {linkedProvider && (
                      <div className="cs-col-span-full-sm cs-stack-sm">
                        <p className="cs-doctor-verify-line cs-mt-1">
                          <ShieldCheck size={16} /> Clinic verification:{' '}
                          <span className="cs-fw-semibold">
                            {linkedProvider.verificationStatus === 'verified'
                              ? 'Verified'
                              : linkedProvider.verificationStatus === 'rejected'
                                ? 'Rejected'
                                : 'Pending admin verification'}
                          </span>
                        </p>
                        {linkedProvider.verificationStatus === 'rejected' && linkedProvider.rejectionReason && (
                          <p className="cs-error-inline" role="note">
                            Clinic rejection reason: {linkedProvider.rejectionReason}. Update the details above and save to resubmit for review.
                          </p>
                        )}
                        {linkedProvider.verificationStatus === 'verified' && linkedProvider.pendingUpdate?.status === 'pending' && (
                          <p className="cs-notice-amber" role="status">
                            Updated clinic details are awaiting administrator review:{' '}
                            {[
                              linkedProvider.pendingUpdate.name,
                              linkedProvider.pendingUpdate.address?.street,
                              linkedProvider.pendingUpdate.address?.city,
                              linkedProvider.pendingUpdate.address?.state,
                            ].filter(Boolean).join(', ')}. Your verified clinic details above remain live until approved.
                          </p>
                        )}
                        {linkedProvider.verificationStatus === 'verified' && linkedProvider.pendingUpdate?.status === 'rejected' && (
                          <p className="cs-error-inline" role="note">
                            Last clinic update request was rejected
                            {linkedProvider.pendingUpdate.rejectionReason
                              ? `: ${linkedProvider.pendingUpdate.rejectionReason}. `
                              : '. '}
                            Your verified clinic details remain active.
                          </p>
                        )}
                      </div>
                    )}
                    <label className="cs-form-label cs-col-span-full-sm">Professional bio
                      <textarea className="form-control cs-form-control-mt cs-textarea-md" maxLength={1000} onChange={(event) => setProfileForm((current) => ({ ...current, bio: event.target.value }))} value={profileForm.bio} />
                    </label>
                  </div>
                  <p className="cs-doctor-verify-line"><ShieldCheck size={16} /> Profile verification: <span className="cs-fw-semibold">{profileVerificationMessage}</span></p>
                  <button className="btn-primary cs-mt-4" disabled={profileSaving} type="submit"><Save size={16} /> {profileSaving ? 'Saving…' : profile ? 'Save profile' : 'Submit for review'}</button>
                </form>
              ) : <LoadingState label="Loading doctor profile" />}
            </section>
          )}
            </>
          )}
        </main>
      </div>

      {appointmentDetails && (
        <div className="cs-modal-overlay" onClick={() => setAppointmentDetails(null)}>
          <section
            aria-labelledby="appointment-details-heading"
            aria-modal="true"
            className="cs-modal-card cs-modal-card--xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="cs-modal-head--plain">
              <div>
                <p className="eyebrow">Today’s schedule</p>
                <h2 className="cs-doctor-modal-h2" id="appointment-details-heading">Appointment details</h2>
              </div>
              <button aria-label="Close appointment details" className="cs-modal-close" onClick={() => setAppointmentDetails(null)} type="button"><X aria-hidden="true" size={18} /></button>
            </div>
            <dl className="cs-doctor-detail-dl">
              <div><dt className="cs-patient-dt">Patient</dt><dd className="cs-doctor-detail-dd cs-doctor-detail-dd--strong">{fullName(appointmentDetails.patientId)}</dd></div>
              <div><dt className="cs-patient-dt">Time</dt><dd className="cs-doctor-detail-dd">{dateTime(appointmentDetails.bookingDetails?.slotStartTime)}</dd></div>
              <div><dt className="cs-patient-dt">Type</dt><dd className="cs-doctor-detail-dd">{appointmentDetails.bookingDetails?.appointmentType || 'Consultation'}</dd></div>
              <div><dt className="cs-patient-dt">Status</dt><dd className="cs-doctor-detail-dd cs-caps">{appointmentDetails.status.replace('_', ' ')}</dd></div>
              {appointmentDetails.reasonForVisit && <div className="cs-col-span-full-sm"><dt className="cs-patient-dt">Visit details</dt><dd className="cs-doctor-detail-dd cs-doctor-detail-dd--pre">{appointmentDetails.reasonForVisit}</dd></div>}
            </dl>
            <div className="cs-modal-footer--plain cs-mt-6">
              <button className="btn-secondary" onClick={() => setAppointmentDetails(null)} type="button">Close</button>
            </div>
          </section>
        </div>
      )}

      {editingSlot && (
        <div className="cs-modal-overlay" role="presentation">
          <form aria-labelledby="edit-slot-heading" className="cs-modal-card cs-modal-card--sm" onSubmit={saveSlotEdit} role="dialog" aria-modal="true">
            <h2 className="cs-heading-lg-ink" id="edit-slot-heading">Edit availability</h2>
            <label className="cs-form-label cs-mt-4">Starts
              <input className="form-control cs-form-control-mt" onChange={(event) => setEditSlotValues((current) => ({ ...current, startTime: event.target.value }))} required type="datetime-local" value={editSlotValues.startTime} />
            </label>
            <label className="cs-form-label cs-mt-3">Ends
              <input className="form-control cs-form-control-mt" onChange={(event) => setEditSlotValues((current) => ({ ...current, endTime: event.target.value }))} required type="datetime-local" value={editSlotValues.endTime} />
            </label>
            <div className="cs-modal-footer--plain cs-mt-5">
              <button className="btn-secondary" onClick={() => setEditingSlot(null)} type="button">Close</button>
              <button className="btn-primary" type="submit"><Save size={15} /> Save slot</button>
            </div>
          </form>
        </div>
      )}

      {selectedAppointment && (
        <div className="cs-modal-overlay" role="presentation">
          <form aria-labelledby="consultation-notes-heading" className="cs-modal-card" onSubmit={saveNotes} role="dialog" aria-modal="true">
            <h2 className="cs-heading-lg-ink" id="consultation-notes-heading">Private consultation notes</h2>
            <p className="cs-copy-slate">Notes are stored on this appointment and are not included in the patient’s basic appointment response.</p>
            <textarea className="form-control cs-mt-4 cs-textarea-lg" maxLength={2000} onChange={(event) => setNotes(event.target.value)} placeholder="Add consultation notes" value={notes} />
            <div className="cs-modal-footer--plain cs-mt-5">
              <button className="btn-secondary" onClick={() => setSelectedAppointment('')} type="button">Close</button>
              <button className="btn-primary" disabled={actionId === selectedAppointment} type="submit"><Save size={15} /> Save notes</button>
            </div>
          </form>
        </div>
      )}

      {photoPreviewOpen && displayedPhotoUrl && (
        <div className="cs-modal-overlay" onClick={() => setPhotoPreviewOpen(false)}>
          <section
            aria-labelledby="doctor-photo-modal-title"
            aria-modal="true"
            className="cs-modal-card"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="cs-modal-head--plain">
              <div>
                <p className="eyebrow">My Profile</p>
                <h2 className="cs-doctor-modal-h2" id="doctor-photo-modal-title">Profile photo</h2>
              </div>
              <button
                aria-label="Close profile photo preview"
                className="cs-modal-close"
                onClick={() => setPhotoPreviewOpen(false)}
                type="button"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>
            <img
              alt={previewUrl ? 'Selected profile preview' : `Dr. ${fullName(user)}`}
              className="cs-doctor-photo-modal-img"
              onError={() => {
                if (!previewUrl) setProfileImageError(true);
                setPhotoPreviewOpen(false);
              }}
              src={displayedPhotoUrl}
            />
            <div className="cs-modal-footer--plain cs-mt-6">
              <button className="btn-secondary" onClick={() => setPhotoPreviewOpen(false)} type="button">
                Close
              </button>
            </div>
          </section>
        </div>
      )}
      {previewReport && (
        <PdfPreviewModal
          onClose={() => setPreviewReport(null)}
          onUnauthorized={setUser}
          report={previewReport}
        />
      )}
    </div>
  );
}
