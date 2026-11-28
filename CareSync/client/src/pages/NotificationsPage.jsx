import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Bell, CheckCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates.jsx';
import { SearchPageHeader } from '../components/SearchPageHeader.jsx';
import { useAuth } from '../context/useAuth.js';
import { api, getApiErrorMessage, withAuthRefresh } from '../services/api.js';

function notificationLink(notification, role) {
  if (role === 'pharmacist') {
    if (notification.relatedModel === 'PrescriptionOrder') return '/pharmacy/orders';
    if (notification.relatedModel === 'Inventory') return '/pharmacy/low-stock';
    if (notification.relatedModel === 'MedicineBatch') return '/pharmacy/batches';
    if (notification.relatedModel === 'PurchaseRequest') return '/pharmacy/purchase-requests';
    if (notification.relatedModel === 'Reservation') return '/pharmacy/orders';
    return null;
  }
  if (
    notification.relatedId &&
    (notification.relatedModel === 'Appointment' || notification.relatedModel === 'LabBooking')
  ) {
    const refId = encodeURIComponent(notification.relatedId);
    return `/care-journey?refModel=${notification.relatedModel}&refId=${refId}`;
  }
  if (notification.relatedModel === 'PrescriptionOrder') return '/prescriptions';
  if (notification.relatedModel === 'Reservation') return '/reservations/my';
  if (notification.relatedModel === 'Waitlist') return '/waitlist';
  if (notification.relatedModel === 'CareJourney') return '/care-journey';
  return null;
}

function formatDate(value) {
  if (!value) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function NotificationsPage() {
  const { user, setUser } = useAuth();
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [savingId, setSavingId] = useState('');
  const [actionError, setActionError] = useState('');
  const requestKey = `${page}:${reloadKey}`;
  const loading = result?.requestKey !== requestKey;
  const notifications = loading ? [] : result.notifications;
  const unreadCount = loading ? 0 : result.unreadCount;
  const pagination = loading ? null : result.pagination;
  const totalPages = pagination ? Math.ceil(pagination.total / pagination.limit) : 0;

  useEffect(() => {
    let active = true;
    withAuthRefresh(() => api.get('/notifications', { params: { page, limit: 20 } }))
      .then(({ data }) => {
        if (active) setResult({
          requestKey,
          notifications: data.data.notifications,
          unreadCount: data.data.unreadCount,
          pagination: data.data.pagination,
          error: '',
        });
      })
      .catch((requestError) => {
        if (active) {
          if (requestError.response?.status === 401) setUser(null);
          setResult({
            requestKey,
            notifications: [],
            unreadCount: 0,
            pagination: null,
            error: getApiErrorMessage(requestError, 'Notifications could not be loaded.'),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [page, reloadKey, requestKey, setUser]);

  async function markAsRead(notification) {
    if (notification.isRead || savingId) return;
    setSavingId(notification._id);
    setActionError('');
    try {
      await withAuthRefresh(() => api.patch(`/notifications/${notification._id}/read`));
      setResult((current) => current?.requestKey === requestKey
        ? {
          ...current,
          notifications: current.notifications.map((item) => (
            item._id === notification._id ? { ...item, isRead: true } : item
          )),
          unreadCount: Math.max(0, current.unreadCount - 1),
        }
        : current);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'This notification could not be marked as read.'));
    } finally {
      setSavingId('');
    }
  }

  async function markAllAsRead() {
    if (!unreadCount || savingId) return;
    setSavingId('all');
    setActionError('');
    try {
      await withAuthRefresh(() => api.patch('/notifications/read-all'));
      setResult((current) => current?.requestKey === requestKey
        ? {
          ...current,
          notifications: current.notifications.map((notification) => ({ ...notification, isRead: true })),
          unreadCount: 0,
        }
        : current);
    } catch (requestError) {
      if (requestError.response?.status === 401) setUser(null);
      setActionError(getApiErrorMessage(requestError, 'Notifications could not be marked as read.'));
    } finally {
      setSavingId('');
    }
  }

  return (
    <div className="cs-container-narrow-5">
      <SearchPageHeader
        description="In-app updates for supported appointment and lab booking events. No email or SMS delivery is configured."
        eyebrow="Your updates"
        icon={Bell}
        title="Notifications"
      />
      <div className="cs-notif-toolbar">
        <p aria-live="polite" className="cs-notif-count">
          {unreadCount} unread
        </p>
        <button className="btn-secondary" disabled={!unreadCount || Boolean(savingId)} onClick={markAllAsRead} type="button">
          <CheckCheck aria-hidden="true" size={16} />
          {savingId === 'all' ? 'Updating…' : 'Mark all as read'}
        </button>
      </div>
      {actionError && <p className="cs-error-inline cs-mb-4" role="alert">{actionError}</p>}
      {loading && (
        <LoadingState label="Loading notifications" />
      )}
      {!loading && result.error && (
        <ErrorState message={result.error} onRetry={() => setReloadKey((value) => value + 1)} />
      )}
      {!loading && !result.error && notifications.length === 0 && (
        <EmptyState title="You’re all caught up" message="Supported appointment and lab booking updates will appear here." />
      )}
      {!loading && !result.error && notifications.length > 0 && (
        <div className="cs-stack-sm">
          {notifications.map((notification) => {
            const href = user.role === 'lab_staff' && notification.relatedModel === 'LabBooking'
              ? '/lab-dashboard#bookings'
              : notificationLink(notification, user.role);
            return (
              <article
                className={`cs-notif-card${notification.isRead ? '' : ' cs-notif-card--unread'}`}
                key={notification._id}
              >
                <div className="cs-notif-row">
                  <div className="cs-notif-left">
                    {!notification.isRead && <span aria-label="Unread" className="cs-notif-dot" />}
                    <div>
                      <h2 className="cs-timeline-title">{notification.title}</h2>
                      <p className="cs-notif-msg">{notification.message}</p>
                      <time className="cs-notif-time" dateTime={notification.createdAt}>
                        {formatDate(notification.createdAt)}
                      </time>
                    </div>
                  </div>
                  <div className="cs-notif-actions">
                    {!notification.isRead && (
                      <button
                        className="quiet-link cs-notif-action-link"
                        disabled={Boolean(savingId)}
                        onClick={() => markAsRead(notification)}
                        type="button"
                      >
                        {savingId === notification._id ? 'Updating…' : 'Mark as read'}
                      </button>
                    )}
                    {href && (
                      <Link
                        className="quiet-link cs-notif-action-link"
                        onClick={() => markAsRead(notification)}
                        to={href}
                      >
                        View related item
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {!loading && !result.error && pagination?.total > 0 && totalPages > 1 && (
        <nav aria-label="Notification pages" className="cs-pagination">
          <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} type="button">
            <ArrowLeft aria-hidden="true" size={16} /> Previous
          </button>
          <p aria-live="polite" className="cs-pagination-label">Page {pagination.page} of {totalPages}</p>
          <button className="btn-secondary" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} type="button">
            Next <ArrowRight aria-hidden="true" size={16} />
          </button>
        </nav>
      )}
    </div>
  );
}
