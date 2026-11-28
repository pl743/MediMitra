import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, Bell, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight,
  Clock3, Download, Eye, FileText, Info, LayoutDashboard, LogOut, Menu, Plus, RefreshCw,
  Save, ShieldCheck, Stethoscope, Trash2, UserRound, Users, X,
} from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { api, downloadAuthorizedPdf, extractApiErrorMessage, getApiErrorMessage, withAuthRefresh } from '../services/api.js';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';

const navigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'appointments', label: 'My Appointments', icon: CalendarDays },
  { id: 'patients', label: 'My Patients', icon: Users },
  { id: 'prescriptions', label: 'Prescriptions', icon: FileText },
  { id: 'records', label: 'Medical Records', icon: ShieldCheck },
  { id: 'availability', label: 'Availability & Schedule', icon: Clock3 },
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
  if (status === 'completed') return 'bg-teal-50 text-teal-800';
  if (status === 'confirmed') return 'bg-blue-50 text-blue-800';
  if (status === 'cancelled' || status === 'no_show') return 'bg-slate-100 text-slate-600';
  return 'bg-amber-50 text-amber-800';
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

export function DoctorDashboardPage() {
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
  const [sharedRecordActionNotice, setSharedRecordActionNotice] = useState('');
  const [sharedAppointmentDetails, setSharedAppointmentDetails] = useState(null);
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

  const requestDashboard = useCallback(() => Promise.allSettled([
      withAuthRefresh(() => api.get('/doctors/profile')),
      withAuthRefresh(() => api.get('/appointments/doctor-schedule')),
      withAuthRefresh(() => api.get('/doctors/slots/my')),
      withAuthRefresh(() => api.get('/prescriptions/doctor', { params: { page: 1, limit: 50 } })),
  ]), []);

  const applyDashboardResults = useCallback(([
    profileResult,
    appointmentResult,
    slotResult,
    prescriptionResult,
  ]) => {
    setActionError('');

    if (profileResult.status === 'fulfilled') {
      const { profile: doctorProfile, user: doctorUser } = profileResult.value.data.data;
      setProfile(doctorProfile);
      setProfileForm({
        firstName: doctorUser.firstName || '',
        lastName: doctorUser.lastName || '',
        phone: doctorUser.phone || '',
        specialty: doctorProfile.specialty || '',
        qualifications: (doctorProfile.qualifications || []).join(', '),
        experience: doctorProfile.experience ?? '',
        consultationFee: doctorProfile.consultationFee ?? '',
        bio: doctorProfile.bio || '',
        languages: (doctorProfile.languages || []).join(', '),
      });
      setProfileError('');
    } else if (profileResult.reason?.response?.status === 404) {
      setProfile(null);
      setProfileForm({
        firstName: user?.firstName || '',
        lastName: user?.lastName || '',
        phone: user?.phone || '',
        specialty: '',
        qualifications: '',
        experience: '',
        consultationFee: '',
        bio: '',
        languages: '',
      });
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
  }, [user?.firstName, user?.lastName, user?.phone]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    const results = await requestDashboard();
    applyDashboardResults(results);
    setLoading(false);
  }, [applyDashboardResults, requestDashboard]);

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
  }, [applyDashboardResults, requestDashboard]);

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

  const todayAppointments = useMemo(() => {
    return appointments.filter((appointment) => {
      const startTime = appointment.bookingDetails?.slotStartTime;
      return appointment.status !== 'cancelled'
        && startTime
        && isSameLocalDay(startTime, now);
    });
  }, [appointments, now]);
  const pendingCount = appointments.filter((appointment) => appointment.status === 'booked').length;
  const completedCount = appointments.filter((appointment) => appointment.status === 'completed').length;
  const patients = useMemo(() => {
    const byId = new Map();
    appointments.forEach((appointment) => {
      const id = patientId(appointment);
      if (id && appointment.patientId && typeof appointment.patientId === 'object') {
        byId.set(id, appointment.patientId);
      }
    });
    return [...byId.entries()].map(([id, patient]) => ({ id, patient }));
  }, [appointments]);
  const todaySchedule = useMemo(() => [...todayAppointments].sort((first, second) =>
    Date.parse(first.bookingDetails?.slotStartTime) - Date.parse(second.bookingDetails?.slotStartTime)
  ), [todayAppointments]);
  const recentPatients = useMemo(() => patients.map((entry) => {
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
  }).slice(0, 4), [appointments, now, patients]);
  const appointmentTrendData = useMemo(() => appointmentTrend(
    appointments,
    appointmentTrendRange,
    now
  ), [appointments, appointmentTrendRange, now]);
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
    profile: 'Manage your professional profile and verification details.',
  }[section];
  const selectedPatient = patients.find((entry) => entry.id === selectedPatientId);
  const appointmentForNotes = appointments.find((appointment) => appointment._id === selectedAppointment);
  let profileVerificationMessage = 'Pending admin verification';
  if (user?.isVerified) profileVerificationMessage = 'Verified';
  if (profile?.verificationStatus === 'rejected') {
    profileVerificationMessage = 'Rejected — update and contact an administrator';
  }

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

  async function downloadSharedReport(record) {
    setSharedRecordActionError('');
    setSharedRecordActionNotice('');
    setSharedRecordActionId(record.recordId);
    try {
      await downloadAuthorizedPdf(
        `/reports/${record.recordId}/download`,
        record.recordName || `lab-report-${record.recordId}.pdf`
      );
      setSharedRecordActionNotice('Shared lab report PDF downloaded.');
    } catch (error) {
      if (error.response?.status === 401) setUser(null);
      setSharedRecordActionError(
        await extractApiErrorMessage(error, 'This shared lab report is no longer available.')
      );
    } finally {
      setSharedRecordActionId('');
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (!profileForm) return;
    setProfileSaving(true);
    setActionError('');
    setActionNotice('');
    const payload = {
      ...profileForm,
      experience: profileForm.experience === '' ? undefined : Number(profileForm.experience),
      consultationFee: profileForm.consultationFee === '' ? undefined : Number(profileForm.consultationFee),
      qualifications: profileForm.qualifications.split(',').map((item) => item.trim()).filter(Boolean),
      languages: profileForm.languages.split(',').map((item) => item.trim()).filter(Boolean),
    };
    try {
      const { data } = await withAuthRefresh(() => (
        profile
          ? api.put('/doctors/profile', payload)
          : api.post('/doctors/profile', payload)
      ));
      setProfile(data.data.profile);
      setProfileForm((current) => ({ ...current, ...data.data.user, qualifications: payload.qualifications.join(', '), languages: payload.languages.join(', ') }));
      setUser(data.data.user);
      setActionNotice('Profile updated.');
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Profile could not be updated.'));
    } finally {
      setProfileSaving(false);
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
      <div className="space-y-3">
        {list.map((appointment) => {
          const patient = appointment.patientId && typeof appointment.patientId === 'object' ? appointment.patientId : null;
          const canAccept = appointment.status === 'booked';
          const canComplete = appointment.status === 'confirmed';
          return (
            <article className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" key={appointment._id}>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-ink">{fullName(patient) || 'Patient'}</h3>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusStyle(appointment.status)}`}>
                      {appointment.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-600">{dateTime(appointment.bookingDetails?.slotStartTime)}</p>
                  {appointment.reasonForVisit && <p className="mt-2 text-sm leading-6 text-slate-600">Reason: {appointment.reasonForVisit}</p>}
                  {patient?.phone && <p className="mt-1 text-sm text-slate-600">Phone: {patient.phone}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {patient && (
                    <button className="btn-secondary px-3 py-2 text-xs" onClick={() => { setSelectedPatientId(patientId(appointment)); setSection('patients'); }} type="button">
                      Patient details
                    </button>
                  )}
                  {canAccept && (
                    <>
                      <button className="btn-primary px-3 py-2 text-xs" disabled={actionId === appointment._id} onClick={() => updateAppointment(appointment, 'confirmed')} type="button">
                        Accept
                      </button>
                      <button className="btn-secondary px-3 py-2 text-xs" disabled={actionId === appointment._id} onClick={() => updateAppointment(appointment, 'cancel')} type="button">
                        Reject
                      </button>
                    </>
                  )}
                  {appointment.status === 'confirmed' && (
                    <button className="btn-secondary px-3 py-2 text-xs" disabled={actionId === appointment._id} onClick={() => updateAppointment(appointment, 'cancel')} type="button">
                      Cancel
                    </button>
                  )}
                  {canComplete && (
                    <button className="btn-primary px-3 py-2 text-xs" disabled={actionId === appointment._id} onClick={() => updateAppointment(appointment, 'completed')} type="button">
                      Mark complete
                    </button>
                  )}
                  {['confirmed', 'completed'].includes(appointment.status) && (
                    <button className="btn-secondary px-3 py-2 text-xs" onClick={() => { setSelectedAppointment(appointment._id); setNotes(appointment.consultationNotes || ''); }} type="button">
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
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#102a43]">Appointment requests</h2>
          <p className="mt-1 text-sm text-slate-500">Manage visit status and private consultation notes.</p>
        </div>
        <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900">{appointments.length} total</span>
      </div>
      {appointmentError ? <ErrorState message={appointmentError} onRetry={loadDashboard} /> : <div className="mt-5">{renderAppointments(appointments)}</div>}
    </section>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {mobileMenuOpen && (
        <button
          aria-label="Close navigation overlay"
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          type="button"
        />
      )}
      <aside className={`${sidebarCollapsed ? 'lg:w-[84px]' : 'lg:w-[248px]'} fixed bottom-0 left-0 top-0 z-50 flex w-[280px] -translate-x-full flex-col border-r border-slate-200 bg-[#102a43] text-white transition-all duration-200 lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : ''}`}>
        <div className="flex h-[76px] items-center justify-between border-b border-white/10 px-5">
          <button className="flex items-center gap-3 text-left" onClick={() => { setSection('overview'); setMobileMenuOpen(false); }} type="button">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-500 text-white"><Stethoscope aria-hidden="true" size={21} /></span>
            {!sidebarCollapsed && <span><span className="block text-lg font-bold leading-tight">CareSync</span><span className="block text-[11px] font-medium text-slate-300">Doctor Workspace</span></span>}
          </button>
          <button aria-label="Close navigation" className="text-slate-300 lg:hidden" onClick={() => setMobileMenuOpen(false)} type="button"><X size={20} /></button>
        </div>
        <nav aria-label="Doctor dashboard" className="flex-1 space-y-1 overflow-y-auto p-3">
          {navigation.slice(0, 6).map(({ id, label, icon: Icon }) => (
            <button
              aria-current={section === id ? 'page' : undefined}
              className={`flex w-full items-center rounded-xl px-3 py-3 text-sm font-semibold transition ${sidebarCollapsed ? 'justify-center' : 'gap-3'} ${section === id ? 'bg-teal-500 text-white shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}
              key={id}
              onClick={() => { setSection(id); setMobileMenuOpen(false); }}
              title={sidebarCollapsed ? label : undefined}
              type="button"
            >
              <Icon aria-hidden="true" className="shrink-0" size={18} />
              {!sidebarCollapsed && <span>{label}</span>}
            </button>
          ))}
          <Link
            aria-label={sidebarCollapsed ? 'Notifications' : undefined}
            className={`flex items-center rounded-xl px-3 py-3 text-sm font-semibold transition ${sidebarCollapsed ? 'justify-center' : 'gap-3'} text-slate-300 hover:bg-white/10 hover:text-white`}
            onClick={() => setMobileMenuOpen(false)}
            title={sidebarCollapsed ? 'Notifications' : undefined}
            to="/notifications"
          >
            <Bell aria-hidden="true" className="shrink-0" size={18} />
            {!sidebarCollapsed && <span>Notifications</span>}
          </Link>
          {navigation.slice(6).map(({ id, label, icon: Icon }) => (
            <button
              aria-current={section === id ? 'page' : undefined}
              className={`flex w-full items-center rounded-xl px-3 py-3 text-sm font-semibold transition ${sidebarCollapsed ? 'justify-center' : 'gap-3'} ${section === id ? 'bg-teal-500 text-white shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}
              key={id}
              onClick={() => { setSection(id); setMobileMenuOpen(false); }}
              title={sidebarCollapsed ? label : undefined}
              type="button"
            >
              <Icon aria-hidden="true" className="shrink-0" size={18} />
              {!sidebarCollapsed && <span>{label}</span>}
            </button>
          ))}
          <button
            className={`flex w-full items-center rounded-xl px-3 py-3 text-sm font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white ${sidebarCollapsed ? 'justify-center' : 'gap-3'}`}
            onClick={handleLogout}
            title={sidebarCollapsed ? 'Log out' : undefined}
            type="button"
          >
            <LogOut aria-hidden="true" className="shrink-0" size={18} />
            {!sidebarCollapsed && <span>Log out</span>}
          </button>
        </nav>
        <button
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden h-12 items-center justify-center border-t border-white/10 text-slate-300 hover:text-white lg:flex"
          onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          type="button"
        >
          {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </aside>

      <div className={`min-h-screen transition-[padding] ${sidebarCollapsed ? 'lg:pl-[84px]' : 'lg:pl-[248px]'}`}>
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 xl:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button aria-label="Open navigation" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-700 lg:hidden" onClick={() => setMobileMenuOpen(true)} type="button"><Menu size={20} /></button>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-[#102a43] sm:text-xl">Welcome back, Dr. {fullName(user)}</p>
              <p className="hidden truncate text-xs text-slate-500 sm:block">{currentDate} <span aria-hidden="true">·</span> {profile?.specialty || 'CareSync Doctor Workspace'}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link aria-label="Notifications" className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-900" to="/notifications">
              <Bell aria-hidden="true" size={18} />
            </Link>
            <div className="relative">
              <button
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="Open doctor profile menu"
                className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 text-slate-700 transition hover:border-teal-200 hover:bg-slate-50"
                onClick={() => setProfileMenuOpen((open) => !open)}
                type="button"
              >
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-teal-50 text-xs font-bold text-teal-900">
                  {fullName(user).split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}
                </span>
                <span className="hidden max-w-32 truncate text-sm font-semibold sm:block">{fullName(user)}</span>
                <ChevronDown aria-hidden="true" size={15} />
              </button>
              {profileMenuOpen && (
                <div className="absolute right-0 top-12 z-40 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl" role="menu">
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="truncate text-sm font-semibold text-[#102a43]">Dr. {fullName(user)}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{profile?.specialty || 'Doctor account'}</p>
                  </div>
                  <button className="mt-1 w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50" onClick={() => { setSection('profile'); setProfileMenuOpen(false); }} role="menuitem" type="button">My dashboard profile</button>
                  <Link className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" onClick={() => setProfileMenuOpen(false)} role="menuitem" to="/profile">Account settings</Link>
                  <button className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-700 hover:bg-rose-50" onClick={() => { setProfileMenuOpen(false); handleLogout(); }} role="menuitem" type="button">Log out</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 sm:py-8 xl:px-8">
          <div className="mb-6">
            <p className="text-sm font-semibold text-teal-700">{navigation.find(({ id }) => id === section)?.label}</p>
            <p className="mt-1 text-sm text-slate-500">{sectionDescription}</p>
          </div>
          {actionError && <p className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{actionError}</p>}
          {actionNotice && <p className="mb-5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-950" role="status">{actionNotice}</p>}
          {loading ? <LoadingState label="Loading your practice data" /> : (
            <>
          {section === 'overview' && (
            <>
              {appointmentError ? <ErrorState message={appointmentError} onRetry={loadDashboard} /> : (
                <>
                  <section aria-label="Practice statistics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                      { label: "Today's appointments", value: todaySchedule.length, description: 'Visits scheduled for today', icon: CalendarDays, tone: 'bg-teal-50 text-teal-800' },
                      { label: 'Total patients', value: patients.length, description: 'Patients associated with your appointments', icon: Users, tone: 'bg-blue-50 text-blue-800' },
                      { label: 'Pending requests', value: pendingCount, description: 'Appointments awaiting your response', icon: Clock3, tone: 'bg-amber-50 text-amber-800' },
                      { label: 'Completed consultations', value: completedCount, description: 'Completed appointments in your schedule', icon: Check, tone: 'bg-indigo-50 text-indigo-800' },
                    ].map(({ label, value, description, icon: Icon, tone }) => (
                      <article className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,42,67,0.05)] transition duration-200 hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-lg" key={label}>
                        <div className="flex items-start justify-between">
                          <span className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}><Icon aria-hidden="true" size={20} /></span>
                          <span className="text-slate-300 transition group-hover:text-teal-700"><ArrowRight aria-hidden="true" size={18} /></span>
                        </div>
                        <p className="mt-5 text-sm font-medium text-slate-500">{label}</p>
                        <p className="mt-1 text-3xl font-bold tracking-tight text-[#102a43]">{value}</p>
                        <p className="mt-2 text-xs leading-5 text-slate-400">{description}</p>
                      </article>
                    ))}
                  </section>

                  {profileError && <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">{profileError} Contact an administrator to finish setting up your doctor profile.</p>}
                  {user?.isVerified === false && <p className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status"><ShieldCheck aria-hidden="true" size={17} /> Profile verification is pending administrator approval.</p>}

                  <section aria-label="Appointment analytics" className="mt-6 grid min-w-0 gap-4 xl:grid-cols-2">
                    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h2 className="font-bold text-[#102a43]">Appointment Trends</h2>
                          <p className="mt-1 text-xs text-slate-500">Based on your appointment schedule</p>
                        </div>
                        <select aria-label="Appointment trend period" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15" onChange={(event) => setAppointmentTrendRange(event.target.value)} value={appointmentTrendRange}>
                          <option value="daily">Daily · 7 days</option>
                          <option value="weekly">Weekly · 8 weeks</option>
                          <option value="monthly">Monthly · 6 months</option>
                        </select>
                      </div>
                      {!appointmentTrendData.some((point) => point.appointments > 0) ? (
                        <div className="mt-4 grid h-64 place-items-center rounded-xl bg-slate-50 text-center text-sm text-slate-500">
                          No appointments in this period.
                        </div>
                      ) : (
                        <div aria-label="Line chart of appointments over time" className="mt-4 h-64">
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

                    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                      <div>
                        <h2 className="font-bold text-[#102a43]">Appointment Status</h2>
                        <p className="mt-1 text-xs text-slate-500">Current distribution of your appointments</p>
                      </div>
                      {appointments.length === 0 ? (
                        <div className="mt-4 grid h-64 place-items-center rounded-xl bg-slate-50 text-sm text-slate-500">No appointment status data.</div>
                      ) : (
                        <div className="mt-3 flex min-h-64 flex-col items-center gap-2 sm:flex-row">
                          <div aria-label="Donut chart of appointment statuses" className="h-56 w-full sm:w-1/2">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie data={appointmentStatusData} dataKey="value" innerRadius="60%" nameKey="name" outerRadius="82%" paddingAngle={2}>
                                  {appointmentStatusData.map((item, index) => <Cell fill={appointmentStatusColors[index]} key={item.name} />)}
                                </Pie>
                                <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0' }} />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                          <ul className="grid w-full grid-cols-2 gap-x-4 gap-y-2 sm:w-1/2 sm:grid-cols-1">
                            {appointmentStatusData.map((item, index) => (
                              <li className="flex items-center justify-between gap-2 text-xs sm:text-sm" key={item.name}>
                                <span className="flex items-center gap-2 text-slate-600"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: appointmentStatusColors[index] }} />{item.name}</span>
                                <strong className="text-[#102a43]">{item.value}</strong>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </article>

                    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
                      <div>
                        <h2 className="font-bold text-[#102a43]">Consultation Activity</h2>
                        <p className="mt-1 text-xs text-slate-500">Completed consultations over the selected period</p>
                      </div>
                      {!appointmentTrendData.some((point) => point.completed > 0) ? (
                        <div className="mt-4 grid h-56 place-items-center rounded-xl bg-slate-50 text-sm text-slate-500">No completed consultations in this period.</div>
                      ) : (
                        <div aria-label="Bar chart of completed consultations" className="mt-4 h-56">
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

                  <section className="mt-6 grid min-w-0 gap-4 xl:grid-cols-[1.2fr_0.8fr]">
                    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h2 className="font-bold text-[#102a43]">Today’s Schedule</h2>
                          <p className="mt-1 text-xs text-slate-500">{todaySchedule.length} appointment(s) scheduled today</p>
                        </div>
                        <button className="quiet-link inline-flex items-center gap-1 text-sm" onClick={() => setSection('appointments')} type="button">View all <ArrowRight aria-hidden="true" size={15} /></button>
                      </div>
                      {todaySchedule.length === 0 ? (
                        <div className="mt-4"><EmptyState title="No appointments today" message="Your upcoming schedule will appear here when visits are booked." /></div>
                      ) : (
                        <>
                          <div className="mt-4 hidden overflow-x-auto md:block">
                            <table className="w-full min-w-[640px] text-left text-sm">
                              <thead className="text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="pb-3 font-semibold">Patient</th><th className="pb-3 font-semibold">Time</th><th className="pb-3 font-semibold">Type</th><th className="pb-3 font-semibold">Status</th><th className="pb-3"></th></tr></thead>
                              <tbody className="divide-y divide-slate-100">
                                {todaySchedule.slice(0, 6).map((appointment) => (
                                  <tr className="hover:bg-slate-50/70" key={appointment._id}>
                                    <td className="py-3 pr-4 font-semibold text-[#102a43]">{fullName(appointment.patientId)}</td>
                                    <td className="py-3 pr-4 text-slate-600">{new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(appointment.bookingDetails?.slotStartTime))}</td>
                                    <td className="py-3 pr-4 text-slate-600">{appointment.bookingDetails?.appointmentType || 'Consultation'}</td>
                                    <td className="py-3 pr-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusStyle(appointment.status)}`}>{appointment.status.replace('_', ' ')}</span></td>
                                    <td className="py-3 text-right"><button aria-label={`View details for ${fullName(appointment.patientId)}`} className="font-semibold text-teal-800 hover:text-teal-950" onClick={() => setAppointmentDetails(appointment)} type="button">Details</button></td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div className="mt-4 space-y-2 md:hidden">
                            {todaySchedule.slice(0, 6).map((appointment) => (
                              <article className="rounded-xl border border-slate-100 bg-slate-50/70 p-4" key={appointment._id}>
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-[#102a43]">{fullName(appointment.patientId)}</p>
                                    <p className="mt-1 text-xs text-slate-500">{new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(appointment.bookingDetails?.slotStartTime))} · {appointment.bookingDetails?.appointmentType || 'Consultation'}</p>
                                  </div>
                                  <span className={`rounded-full px-2 py-1 text-[11px] font-semibold capitalize ${statusStyle(appointment.status)}`}>{appointment.status.replace('_', ' ')}</span>
                                </div>
                                <button className="mt-3 text-xs font-semibold text-teal-800" onClick={() => setAppointmentDetails(appointment)} type="button">View details</button>
                              </article>
                            ))}
                          </div>
                        </>
                      )}
                    </article>

                    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h2 className="font-bold text-[#102a43]">Recent Patients</h2>
                          <p className="mt-1 text-xs text-slate-500">Patients associated with your appointments</p>
                        </div>
                        <Users aria-hidden="true" className="text-teal-800" size={18} />
                      </div>
                      {recentPatients.length === 0 ? (
                        <div className="mt-4"><EmptyState title="No associated patients" message="Patient details will appear after an appointment is booked with you." /></div>
                      ) : (
                        <div className="mt-3 divide-y divide-slate-100">
                          {recentPatients.map(({ id, patient, lastAppointment, nextAppointment }) => (
                            <div className="flex items-center justify-between gap-3 py-3" key={id}>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[#102a43]">{fullName(patient)}</p>
                                <p className="mt-1 text-xs text-slate-500">Last: {lastAppointment ? dateTime(lastAppointment.bookingDetails?.slotStartTime) : 'No previous visit'}</p>
                                {nextAppointment && <p className="mt-0.5 text-xs text-teal-800">Next: {dateTime(nextAppointment.bookingDetails?.slotStartTime)}</p>}
                              </div>
                              <button className="shrink-0 rounded-lg px-2 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50" onClick={() => { setSelectedPatientId(id); setSection('patients'); }} type="button">View profile</button>
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  </section>

                  <section aria-label="Quick actions" className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                      { label: 'View appointments', description: 'Review and manage visit requests', icon: CalendarDays, target: 'appointments' },
                      { label: 'Manage availability', description: 'Create or update appointment slots', icon: Clock3, target: 'availability' },
                      { label: 'Create prescription', description: 'Write for a completed consultation', icon: FileText, target: 'prescriptions' },
                      { label: 'Shared medical records', description: 'Review patient-authorized records', icon: ShieldCheck, target: 'records' },
                    ].map(({ label, description, icon: Icon, target }) => (
                      <button className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-teal-200 hover:bg-teal-50/30 hover:shadow-md" key={target} onClick={() => setSection(target)} type="button">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800"><Icon aria-hidden="true" size={18} /></span>
                        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-[#102a43]">{label}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span></span>
                        <ArrowRight aria-hidden="true" className="shrink-0 text-slate-300 transition group-hover:text-teal-800" size={16} />
                      </button>
                    ))}
                  </section>
                </>
              )}
            </>
          )}

          {section === 'appointments' && appointmentPage}

          {section === 'patients' && (
            <section className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
              {appointmentError && <ErrorState message={appointmentError} onRetry={loadDashboard} />}
              {!appointmentError && patients.length === 0 && <div className="xl:col-span-2"><EmptyState title="No associated patients" message="Patient details will appear after an appointment is booked with you." /></div>}
              {!appointmentError && patients.length > 0 && (
                <>
                  <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-3">
                      <h2 className="font-bold text-[#102a43]">Patients linked to your schedule</h2>
                      <p className="mt-1 text-xs text-slate-500">Only patients with appointments assigned to you are listed.</p>
                    </div>
                    <div className="space-y-2">
                    {patients.map(({ id, patient }) => (
                      <button className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${selectedPatientId === id ? 'border-teal-200 bg-teal-50' : 'border-slate-100 bg-white hover:bg-slate-50'}`} key={id} onClick={() => setSelectedPatientId(id)} type="button">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-sm font-bold text-slate-600">{fullName(patient).split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span>
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-[#102a43]">{fullName(patient)}</span><span className="mt-1 block truncate text-xs text-slate-500">{patient.email || 'Contact details unavailable'}</span></span>
                        <ArrowRight aria-hidden="true" className="shrink-0 text-slate-300" size={16} />
                      </button>
                    ))}
                    </div>
                  </article>
                  <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h2 className="font-bold text-[#102a43]">Patient profile</h2>
                    <p className="mt-1 text-xs text-slate-500">Appointment-related details only.</p>
                  {selectedPatient ? (
                    <article className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                      <h3 className="font-bold text-ink">{fullName(selectedPatient.patient)}</h3>
                      <dl className="mt-4 space-y-3 text-sm">
                        <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Email</dt><dd className="mt-1 break-all text-slate-700">{selectedPatient.patient.email || 'Not provided'}</dd></div>
                        <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Phone</dt><dd className="mt-1 text-slate-700">{selectedPatient.patient.phone || 'Not provided'}</dd></div>
                        <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Appointments with you</dt><dd className="mt-1 text-slate-700">{appointments.filter((appointment) => patientId(appointment) === selectedPatient.id).length}</dd></div>
                      </dl>
                      <p className="mt-4 border-t border-slate-200 pt-3 text-xs leading-5 text-slate-500">Other medical history and reports are not included here. Patients must grant record-specific consent before report access.</p>
                    </article>
                  ) : <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">Select a patient to view appointment-related details.</div>}
                  </article>
                </>
              )}
            </section>
          )}

          {section === 'availability' && (
            <section>
              {profileError ? <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">A doctor profile and associated provider are required before you can publish availability.</p> : (
                <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={createAvailability}>
                  <div className="mb-5">
                    <h2 className="font-bold text-[#102a43]">Publish weekly availability</h2>
                    <p className="mt-1 text-sm text-slate-500">Create date-specific slots. This does not create an indefinite recurring schedule.</p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    <label className="text-sm font-semibold text-slate-700">Weekday
                      <select className="form-control mt-1.5" onChange={(event) => setAvailabilityForm((current) => ({ ...current, weekday: event.target.value }))} value={availabilityForm.weekday}>
                        {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((day, index) => <option key={day} value={index}>{day}</option>)}
                      </select>
                    </label>
                    <label className="text-sm font-semibold text-slate-700">First date
                      <input className="form-control mt-1.5" min={dateInputValue(now)} onChange={(event) => setAvailabilityForm((current) => ({ ...current, startDate: event.target.value }))} required type="date" value={availabilityForm.startDate} />
                    </label>
                    <label className="text-sm font-semibold text-slate-700">Repeat for (weeks)
                      <input className="form-control mt-1.5" max="8" min="1" onChange={(event) => setAvailabilityForm((current) => ({ ...current, weeks: event.target.value }))} type="number" value={availabilityForm.weeks} />
                    </label>
                    <label className="text-sm font-semibold text-slate-700">Start time
                      <input className="form-control mt-1.5" onChange={(event) => setAvailabilityForm((current) => ({ ...current, startTime: event.target.value }))} required type="time" value={availabilityForm.startTime} />
                    </label>
                    <label className="text-sm font-semibold text-slate-700">End time
                      <input className="form-control mt-1.5" onChange={(event) => setAvailabilityForm((current) => ({ ...current, endTime: event.target.value }))} required type="time" value={availabilityForm.endTime} />
                    </label>
                    <label className="text-sm font-semibold text-slate-700">Appointment length
                      <select className="form-control mt-1.5" onChange={(event) => setAvailabilityForm((current) => ({ ...current, duration: event.target.value }))} value={availabilityForm.duration}>
                        {[15, 20, 30, 45, 60, 90, 120].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
                      </select>
                    </label>
                  </div>
                  <button className="btn-primary mt-4" disabled={slotSaving || !profile} type="submit"><Plus size={16} /> {slotSaving ? 'Adding slots…' : 'Add availability'}</button>
                </form>
              )}
              <article className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div><h2 className="font-bold text-[#102a43]">Your appointment slots</h2><p className="mt-1 text-xs text-slate-500">Update or remove unbooked future slots.</p></div>
                  <Clock3 aria-hidden="true" className="text-teal-800" size={18} />
                </div>
                {slotError && <ErrorState message={slotError} onRetry={loadDashboard} />}
                {!slotError && slots.length === 0 && <EmptyState title="No slots found" message="Add availability to make appointment times available." />}
                {!slotError && slots.length > 0 && (
                  <div className="space-y-2">
                    {slots.map((slot) => (
                      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center" key={slot._id}>
                        <div>
                          <p className="font-semibold text-ink">{dateTime(slot.startTime)} – {new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(slot.endTime))}</p>
                          <p className="mt-1 text-xs text-slate-500">{slot.isBooked ? 'Booked' : 'Available'}</p>
                        </div>
                        {!slot.isBooked && Date.parse(slot.startTime) > now && (
                          <div className="flex gap-2">
                            <button className="btn-secondary px-3 py-2 text-xs" onClick={() => { setEditingSlot(slot); setEditSlotValues({ startTime: localDateTimeValue(slot.startTime), endTime: localDateTimeValue(slot.endTime) }); }} type="button">Edit</button>
                            <button aria-label="Delete availability slot" className="btn-secondary px-3 py-2 text-xs text-rose-700" onClick={() => deleteSlot(slot)} type="button"><Trash2 size={15} /> Delete</button>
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
            <section className="space-y-5">
              <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={createPrescription}>
                <div className="mb-5">
                  <h2 className="font-bold text-[#102a43]">Create prescription</h2>
                  <p className="mt-1 text-sm text-slate-500">Prescriptions are available for completed consultations.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-semibold text-slate-700">Completed appointment
                    <select className="form-control mt-1.5" onChange={(event) => setPrescriptionDraft((current) => ({ ...current, appointmentId: event.target.value }))} required value={prescriptionDraft.appointmentId}>
                      <option value="">Choose an appointment</option>
                      {appointments.filter((appointment) => appointment.status === 'completed' && !prescriptions.some((prescription) => prescription.appointmentId?._id === appointment._id || prescription.appointmentId === appointment._id)).map((appointment) => (
                        <option key={appointment._id} value={appointment._id}>
                          {fullName(appointment.patientId)} · {dateTime(appointment.bookingDetails?.slotStartTime)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Diagnosis
                    <textarea className="form-control mt-1.5 min-h-20" maxLength={1000} onChange={(event) => setPrescriptionDraft((current) => ({ ...current, diagnosis: event.target.value }))} required value={prescriptionDraft.diagnosis} />
                  </label>
                  {[
                    ['name', 'Medicine name'],
                    ['dosage', 'Dosage'],
                    ['frequency', 'Frequency'],
                    ['duration', 'Duration'],
                  ].map(([field, label]) => (
                    <label className="text-sm font-semibold text-slate-700" key={field}>{label}
                      <input className="form-control mt-1.5" maxLength={120} onChange={(event) => setPrescriptionDraft((current) => ({ ...current, [field]: event.target.value }))} required value={prescriptionDraft[field]} />
                    </label>
                  ))}
                  <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Instructions (optional)
                    <textarea className="form-control mt-1.5 min-h-20" maxLength={500} onChange={(event) => setPrescriptionDraft((current) => ({ ...current, instructions: event.target.value }))} value={prescriptionDraft.instructions} />
                  </label>
                </div>
                <button className="btn-primary mt-4" disabled={prescriptionSaving || !prescriptionDraft.appointmentId} type="submit">{prescriptionSaving ? 'Saving…' : 'Save prescription'}</button>
              </form>
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-[#102a43]">Previously issued</h2><p className="mt-1 text-xs text-slate-500">Prescriptions created during your consultations.</p></div><FileText aria-hidden="true" className="text-teal-800" size={18} /></div>
                {prescriptions.length === 0 ? <EmptyState title="No prescriptions yet" message="Prescriptions you create for completed consultations will appear here." /> : (
                <div className="space-y-3">
                  {prescriptions.map((prescription) => (
                    <article className="rounded-xl border border-slate-100 bg-slate-50/70 p-4" key={prescription._id}>
                      <p className="font-semibold text-ink">{fullName(prescription.patientId)} · {dateTime(prescription.issuedAt)}</p>
                      <p className="mt-2 text-sm text-slate-700"><span className="font-semibold">Diagnosis:</span> {prescription.diagnosis}</p>
                      <ul className="mt-3 space-y-2 text-sm text-slate-600">
                        {prescription.medicines.map((medicine) => <li key={`${medicine.name}-${medicine.dosage}`}><span className="font-semibold text-slate-800">{medicine.name}</span> · {medicine.dosage} · {medicine.frequency} · {medicine.duration}{medicine.instructions ? ` · ${medicine.instructions}` : ''}</li>)}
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
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="eyebrow">Patient-authorized access</p>
                  <h1 className="mt-1 text-2xl font-bold text-ink">Shared Medical Records</h1>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                    Only records a patient shared specifically with you appear here. Access is checked again whenever you view or download a record.
                  </p>
                </div>
                <button
                  className="btn-secondary inline-flex items-center gap-2 self-start"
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

              <aside className="mt-5 flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 p-4 sm:p-5" role="note">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-blue-800 shadow-sm"><Info aria-hidden="true" size={18} /></span>
                <div className="space-y-1.5 text-sm leading-6 text-blue-950">
                  <p>Patient records are not browsable from this dashboard. Record access must be explicitly granted by the patient for a specific record and recipient.</p>
                  <p>Lab report downloads require a published report and an active, record-specific patient consent. No records are shown without that consent workflow.</p>
                </div>
              </aside>

              {sharedRecordActionError && <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{sharedRecordActionError}</p>}
              {sharedRecordActionNotice && <p className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-950" role="status">{sharedRecordActionNotice}</p>}
              {sharedRecordsLoading ? (
                <div className="mt-5"><LoadingState label="Loading patient-shared records" /></div>
              ) : sharedRecordsError ? (
                <div className="mt-5">
                  <ErrorState
                    message={sharedRecordsError}
                    onRetry={() => {
                      setSharedRecordsLoading(true);
                      setSharedRecordsReloadKey((key) => key + 1);
                    }}
                  />
                </div>
              ) : sharedRecords.length === 0 ? (
                <div className="mt-5">
                  <EmptyState
                    title="No shared medical records"
                    message="No patients have shared medical records with you yet."
                  />
                </div>
              ) : (
                <div className="mt-5 space-y-3">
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
                      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={record.consentId}>
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            {active ? (
                              <>
                                <h2 className="font-bold text-ink">{record.recordName}</h2>
                                <p className="mt-1 text-sm text-slate-600">
                                  {record.patientName} <span aria-hidden="true">·</span> {recordTypeLabel}
                                </p>
                              </>
                            ) : (
                              <h2 className="font-bold text-ink">{recordTypeLabel} access</h2>
                            )}
                            <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                              <div>
                                <dt className="text-slate-500">Shared</dt>
                                <dd className="font-medium text-slate-800">{dateTime(record.sharedAt)}</dd>
                              </div>
                              <div>
                                <dt className="text-slate-500">Consent expiry</dt>
                                <dd className="font-medium text-slate-800">{dateTime(record.expiresAt)}</dd>
                              </div>
                              {active && record.appointment && (
                                <div>
                                  <dt className="text-slate-500">Appointment</dt>
                                  <dd className="font-medium capitalize text-slate-800">
                                    {record.appointment.status.replaceAll('_', ' ')} · {dateTime(record.appointment.date)}
                                  </dd>
                                </div>
                              )}
                            </dl>
                            <p className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                              active ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'
                            }`} role="status">
                              {statusLabel}
                            </p>
                          </div>
                          {active && (
                            <div className="flex shrink-0 gap-2">
                              {record.recordType === 'Appointment' ? (
                                <button
                                  className="btn-secondary inline-flex items-center gap-2"
                                  disabled={sharedRecordActionId === record.recordId}
                                  onClick={() => viewSharedAppointment(record)}
                                  type="button"
                                >
                                  <Eye aria-hidden="true" size={16} />
                                  {sharedRecordActionId === record.recordId ? 'Loading…' : 'View record'}
                                </button>
                              ) : (
                                <button
                                  className="btn-primary inline-flex items-center gap-2"
                                  disabled={sharedRecordActionId === record.recordId}
                                  onClick={() => downloadSharedReport(record)}
                                  type="button"
                                >
                                  <Download aria-hidden="true" size={16} />
                                  {sharedRecordActionId === record.recordId ? 'Preparing…' : 'Download report'}
                                </button>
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
                <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" onClick={() => setSharedAppointmentDetails(null)}>
                  <section
                    aria-labelledby="shared-appointment-title"
                    aria-modal="true"
                    className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl"
                    onClick={(event) => event.stopPropagation()}
                    role="dialog"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="eyebrow">Patient-authorized record</p>
                        <h2 className="mt-1 text-xl font-bold text-ink" id="shared-appointment-title">Appointment record</h2>
                      </div>
                      <button aria-label="Close appointment record" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={() => setSharedAppointmentDetails(null)} type="button">
                        <X aria-hidden="true" size={18} />
                      </button>
                    </div>
                    <dl className="mt-5 space-y-3 text-sm">
                      <div>
                        <dt className="text-slate-500">Patient</dt>
                        <dd className="font-semibold text-ink">{fullName(sharedAppointmentDetails.patientId)}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Appointment</dt>
                        <dd className="font-semibold capitalize text-ink">
                          {sharedAppointmentDetails.status.replaceAll('_', ' ')} · {dateTime(sharedAppointmentDetails.bookingDetails?.slotStartTime)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Reason for visit</dt>
                        <dd className="mt-1 whitespace-pre-wrap text-slate-800">{sharedAppointmentDetails.reasonForVisit || 'No reason was provided.'}</dd>
                      </div>
                    </dl>
                  </section>
                </div>
              )}
            </section>
          )}

          {section === 'profile' && (
            <section>
              {profileError ? <ErrorState message={profileError} onRetry={loadDashboard} /> : profileForm ? (
                <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={saveProfile}>
                  <div className="mb-5">
                    <h2 className="font-bold text-[#102a43]">Professional profile</h2>
                    <p className="mt-1 text-sm text-slate-500">Verification and provider assignment are managed by an administrator.</p>
                  </div>
                  {!profile && <p className="mb-4 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">Submit your professional details for administrator review. The administrator assigns a verified clinic or hospital; doctors cannot assign themselves to a provider.</p>}
                  <div className="grid gap-4 sm:grid-cols-2">
                    {[
                      ['firstName', 'First name'], ['lastName', 'Last name'], ['phone', 'Phone'],
                      ['specialty', 'Specialization'], ['qualifications', 'Qualifications (comma separated)'],
                      ['experience', 'Experience (years)'], ['consultationFee', 'Consultation fee'],
                      ['languages', 'Languages (comma separated)'],
                    ].map(([field, label]) => (
                      <label className="text-sm font-semibold text-slate-700" key={field}>{label}
                        <input className="form-control mt-1.5" maxLength={field === 'qualifications' || field === 'languages' ? 1000 : 100} onChange={(event) => setProfileForm((current) => ({ ...current, [field]: event.target.value }))} required={['firstName', 'lastName', 'specialty'].includes(field)} type={['experience', 'consultationFee'].includes(field) ? 'number' : 'text'} value={profileForm[field]} />
                      </label>
                    ))}
                    <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Clinic / hospital
                      <input className="form-control mt-1.5 bg-slate-50" readOnly value={profile?.providerId?.name || 'Assigned by administrator after review'} />
                    </label>
                    <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Professional bio
                      <textarea className="form-control mt-1.5 min-h-28" maxLength={1000} onChange={(event) => setProfileForm((current) => ({ ...current, bio: event.target.value }))} value={profileForm.bio} />
                    </label>
                  </div>
                  <p className="mt-4 flex items-center gap-2 text-sm text-slate-600"><ShieldCheck size={16} /> Profile verification: <span className="font-semibold">{profileVerificationMessage}</span></p>
                  <button className="btn-primary mt-4" disabled={profileSaving} type="submit"><Save size={16} /> {profileSaving ? 'Saving…' : profile ? 'Save profile' : 'Submit for review'}</button>
                </form>
              ) : <LoadingState label="Loading doctor profile" />}
            </section>
          )}
            </>
          )}
        </main>
      </div>

      {appointmentDetails && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" onClick={() => setAppointmentDetails(null)}>
          <section
            aria-labelledby="appointment-details-heading"
            aria-modal="true"
            className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Today’s schedule</p>
                <h2 className="mt-1 text-xl font-bold text-[#102a43]" id="appointment-details-heading">Appointment details</h2>
              </div>
              <button aria-label="Close appointment details" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={() => setAppointmentDetails(null)} type="button"><X aria-hidden="true" size={18} /></button>
            </div>
            <dl className="mt-5 grid gap-4 sm:grid-cols-2">
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Patient</dt><dd className="mt-1 font-semibold text-[#102a43]">{fullName(appointmentDetails.patientId)}</dd></div>
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Time</dt><dd className="mt-1 text-sm text-slate-700">{dateTime(appointmentDetails.bookingDetails?.slotStartTime)}</dd></div>
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Type</dt><dd className="mt-1 text-sm text-slate-700">{appointmentDetails.bookingDetails?.appointmentType || 'Consultation'}</dd></div>
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Status</dt><dd className="mt-1 capitalize text-slate-700">{appointmentDetails.status.replace('_', ' ')}</dd></div>
              {appointmentDetails.reasonForVisit && <div className="sm:col-span-2"><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Visit details</dt><dd className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{appointmentDetails.reasonForVisit}</dd></div>}
            </dl>
            <div className="mt-6 flex justify-end">
              <button className="btn-secondary" onClick={() => setAppointmentDetails(null)} type="button">Close</button>
            </div>
          </section>
        </div>
      )}

      {editingSlot && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" role="presentation">
          <form aria-labelledby="edit-slot-heading" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl" onSubmit={saveSlotEdit} role="dialog" aria-modal="true">
            <h2 className="text-lg font-bold text-ink" id="edit-slot-heading">Edit availability</h2>
            <label className="mt-4 block text-sm font-semibold text-slate-700">Starts
              <input className="form-control mt-1.5" onChange={(event) => setEditSlotValues((current) => ({ ...current, startTime: event.target.value }))} required type="datetime-local" value={editSlotValues.startTime} />
            </label>
            <label className="mt-3 block text-sm font-semibold text-slate-700">Ends
              <input className="form-control mt-1.5" onChange={(event) => setEditSlotValues((current) => ({ ...current, endTime: event.target.value }))} required type="datetime-local" value={editSlotValues.endTime} />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setEditingSlot(null)} type="button">Close</button>
              <button className="btn-primary" type="submit"><Save size={15} /> Save slot</button>
            </div>
          </form>
        </div>
      )}

      {selectedAppointment && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" role="presentation">
          <form aria-labelledby="consultation-notes-heading" className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl" onSubmit={saveNotes} role="dialog" aria-modal="true">
            <h2 className="text-lg font-bold text-ink" id="consultation-notes-heading">Private consultation notes</h2>
            <p className="mt-1 text-sm text-slate-600">Notes are stored on this appointment and are not included in the patient’s basic appointment response.</p>
            <textarea className="form-control mt-4 min-h-40" maxLength={2000} onChange={(event) => setNotes(event.target.value)} placeholder="Add consultation notes" value={notes} />
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setSelectedAppointment('')} type="button">Close</button>
              <button className="btn-primary" disabled={actionId === selectedAppointment} type="submit"><Save size={15} /> Save notes</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
