import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, CalendarDays, Check, Clock3, FileText, LayoutDashboard, LogOut,
  Plus, Save, ShieldCheck, Trash2, UserRound, Users,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';

const navigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'appointments', label: 'Appointments', icon: CalendarDays },
  { id: 'patients', label: 'My Patients', icon: Users },
  { id: 'availability', label: 'Availability & Slots', icon: Clock3 },
  { id: 'prescriptions', label: 'Prescriptions', icon: FileText },
  { id: 'records', label: 'Medical Records', icon: ShieldCheck },
  { id: 'profile', label: 'My Profile', icon: UserRound },
];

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

export function DoctorDashboardPage() {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();
  const [section, setSection] = useState('overview');
  const [profile, setProfile] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [slots, setSlots] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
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
  const upcomingAppointments = appointments.filter((appointment) =>
    ['booked', 'confirmed'].includes(appointment.status)
    && Date.parse(appointment.bookingDetails?.slotStartTime) > now
  ).sort((a, b) => Date.parse(a.bookingDetails.slotStartTime) - Date.parse(b.bookingDetails.slotStartTime));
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
      navigate('/');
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
      <h2 className="text-xl font-bold text-ink">Appointments</h2>
      <p className="mt-1 text-sm text-slate-600">Review requests, manage appointment status, and add private consultation notes.</p>
      {appointmentError ? <ErrorState message={appointmentError} onRetry={loadDashboard} /> : <div className="mt-5">{renderAppointments(appointments)}</div>}
    </section>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-3 shadow-sm lg:sticky lg:top-24">
          <div className="hidden px-3 py-3 lg:block">
            <p className="eyebrow">CareSync</p>
            <p className="mt-1 font-bold text-ink">Doctor workspace</p>
          </div>
          <nav aria-label="Doctor dashboard" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {navigation.map(({ id, label, icon: Icon }) => (
              <button
                aria-current={section === id ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition lg:w-full ${
                  section === id ? 'bg-teal-50 text-teal-900' : 'text-slate-600 hover:bg-slate-50'
                }`}
                key={id}
                onClick={() => setSection(id)}
                type="button"
              >
                <Icon aria-hidden="true" size={17} /> {label}
              </button>
            ))}
            <Link className="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 lg:w-full" to="/notifications">
              <Activity aria-hidden="true" size={17} /> Notifications
            </Link>
            <button className="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-600 hover:bg-slate-50 lg:w-full" onClick={handleLogout} type="button">
              <LogOut aria-hidden="true" size={17} /> Log out
            </button>
          </nav>
        </aside>

        <main className="min-w-0">
          {actionError && <p className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{actionError}</p>}
          {actionNotice && <p className="mb-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-950" role="status">{actionNotice}</p>}

          {section === 'overview' && (
            <>
              <div className="rounded-2xl bg-ink px-5 py-6 text-white sm:px-8 sm:py-8">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-200">Doctor dashboard</p>
                <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Welcome, Dr. {fullName(user)}</h1>
                <p className="mt-2 text-sm leading-6 text-slate-300">{profile?.specialty || 'Manage your CareSync practice and appointments.'}</p>
                {user?.isVerified === false && <p className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm text-amber-100"><ShieldCheck size={16} /> Profile verification is pending admin approval.</p>}
              </div>
              {loading && <div className="mt-6"><LoadingState label="Loading your practice data" /></div>}
              {!loading && appointmentError && <div className="mt-6"><ErrorState message={appointmentError} onRetry={loadDashboard} /></div>}
              {!loading && !appointmentError && (
                <>
                  <section aria-label="Appointment statistics" className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                      { label: 'Total appointments', value: appointments.length, icon: CalendarDays },
                      { label: "Today's appointments", value: todayAppointments.length, icon: Clock3 },
                      { label: 'Pending requests', value: pendingCount, icon: Activity },
                      { label: 'Completed consultations', value: completedCount, icon: Check },
                    ].map(({ label, value, icon: Icon }) => (
                      <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" key={label}>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium text-slate-600">{label}</p>
                          <Icon aria-hidden="true" className="text-teal-800" size={18} />
                        </div>
                        <p className="mt-3 text-3xl font-bold text-ink">{value}</p>
                      </article>
                    ))}
                  </section>
                  <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="font-bold text-ink">Upcoming appointments</h2>
                        <p className="mt-1 text-sm text-slate-600">{upcomingAppointments.length} upcoming patient visit(s)</p>
                      </div>
                      <button className="quiet-link text-sm" onClick={() => setSection('appointments')} type="button">View all</button>
                    </div>
                    <div className="mt-4">{renderAppointments(upcomingAppointments.slice(0, 5))}</div>
                  </section>
                  {profileError && <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">{profileError} Contact an administrator to finish setting up the doctor profile.</p>}
                </>
              )}
            </>
          )}

          {section === 'appointments' && (loading ? <LoadingState label="Loading appointments" /> : appointmentPage)}

          {section === 'patients' && (
            <section>
              <h2 className="text-xl font-bold text-ink">My Patients</h2>
              <p className="mt-1 text-sm text-slate-600">Patients are listed only when they have an appointment assigned to you.</p>
              {appointmentError && <ErrorState message={appointmentError} onRetry={loadDashboard} />}
              {!appointmentError && patients.length === 0 && <div className="mt-5"><EmptyState title="No associated patients" message="Patient details will appear after an appointment is booked with you." /></div>}
              {!appointmentError && patients.length > 0 && (
                <div className="mt-5 grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                  <div className="space-y-2">
                    {patients.map(({ id, patient }) => (
                      <button className={`w-full rounded-xl border p-4 text-left ${selectedPatientId === id ? 'border-teal-700 bg-teal-50' : 'border-slate-200 bg-white'}`} key={id} onClick={() => setSelectedPatientId(id)} type="button">
                        <span className="block font-semibold text-ink">{fullName(patient)}</span>
                        <span className="mt-1 block text-sm text-slate-600">{patient.email || 'Contact details unavailable'}</span>
                      </button>
                    ))}
                  </div>
                  {selectedPatient ? (
                    <article className="rounded-2xl border border-slate-200 bg-white p-5">
                      <h3 className="font-bold text-ink">{fullName(selectedPatient.patient)}</h3>
                      <dl className="mt-4 space-y-3 text-sm">
                        <div><dt className="text-xs font-semibold uppercase text-slate-500">Email</dt><dd className="mt-1 break-all text-slate-700">{selectedPatient.patient.email || 'Not provided'}</dd></div>
                        <div><dt className="text-xs font-semibold uppercase text-slate-500">Phone</dt><dd className="mt-1 text-slate-700">{selectedPatient.patient.phone || 'Not provided'}</dd></div>
                        <div><dt className="text-xs font-semibold uppercase text-slate-500">Appointments with you</dt><dd className="mt-1 text-slate-700">{appointments.filter((appointment) => patientId(appointment) === selectedPatient.id).length}</dd></div>
                      </dl>
                      <p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">Other medical history and reports are not included here. Patients must grant record-specific consent before report access.</p>
                    </article>
                  ) : <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">Select a patient to view appointment-related details.</div>}
                </div>
              )}
            </section>
          )}

          {section === 'availability' && (
            <section>
              <h2 className="text-xl font-bold text-ink">Availability & Slots</h2>
              <p className="mt-1 text-sm text-slate-600">Create date-specific slots in a weekly pattern. The schedule is not an indefinite recurring rule.</p>
              {profileError ? <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">A doctor profile and associated provider are required before you can publish availability.</p> : (
                <form className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" onSubmit={createAvailability}>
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
              <div className="mt-5">
                <h3 className="font-bold text-ink">Your appointment slots</h3>
                {slotError && <ErrorState message={slotError} onRetry={loadDashboard} />}
                {!slotError && slots.length === 0 && <div className="mt-3"><EmptyState title="No slots found" message="Add availability to make appointment times available." /></div>}
                {!slotError && slots.length > 0 && (
                  <div className="mt-3 space-y-2">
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
              </div>
            </section>
          )}

          {section === 'prescriptions' && (
            <section>
              <h2 className="text-xl font-bold text-ink">Prescriptions</h2>
              <p className="mt-1 text-sm text-slate-600">Create prescriptions for completed consultations and review records you have issued.</p>
              <form className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" onSubmit={createPrescription}>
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
              <h3 className="mt-8 font-bold text-ink">Previously issued</h3>
              {prescriptions.length === 0 ? <div className="mt-3"><EmptyState title="No prescriptions yet" message="Prescriptions you create for completed consultations will appear here." /></div> : (
                <div className="mt-3 space-y-3">
                  {prescriptions.map((prescription) => (
                    <article className="rounded-2xl border border-slate-200 bg-white p-5" key={prescription._id}>
                      <p className="font-semibold text-ink">{fullName(prescription.patientId)} · {dateTime(prescription.issuedAt)}</p>
                      <p className="mt-2 text-sm text-slate-700"><span className="font-semibold">Diagnosis:</span> {prescription.diagnosis}</p>
                      <ul className="mt-3 space-y-2 text-sm text-slate-600">
                        {prescription.medicines.map((medicine) => <li key={`${medicine.name}-${medicine.dosage}`}><span className="font-semibold text-slate-800">{medicine.name}</span> · {medicine.dosage} · {medicine.frequency} · {medicine.duration}{medicine.instructions ? ` · ${medicine.instructions}` : ''}</li>)}
                      </ul>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {section === 'records' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
              <h2 className="text-xl font-bold text-ink">Medical Records</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">Patient records are not browsable from this dashboard. Record access must be explicitly granted by the patient for a specific record and recipient.</p>
              <p className="mt-3 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">Lab report downloads require a published report and an active, record-specific patient consent. No records are shown without that consent workflow.</p>
            </section>
          )}

          {section === 'profile' && (
            <section>
              <h2 className="text-xl font-bold text-ink">My Profile</h2>
              <p className="mt-1 text-sm text-slate-600">Manage your professional profile. Verification is controlled by an administrator.</p>
              {profileError ? <ErrorState message={profileError} onRetry={loadDashboard} /> : profileForm ? (
                <form className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" onSubmit={saveProfile}>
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
        </main>
      </div>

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
