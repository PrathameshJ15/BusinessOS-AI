'use client';

import React, { useState, useEffect } from 'react';
import { useApp } from '../../../context/AppContext';
import {
  Calendar as CalendarIcon,
  Clock,
  User,
  Plus,
  IndianRupee,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  X,
  Phone,
  MessageSquare,
} from 'lucide-react';
import { WhatsAppDraftModal } from '@/components/WhatsAppDraftModal';
import { PaymentLinkModal } from '@/components/PaymentLinkModal';

export default function BookingsPage() {
  const { bookings, services, staff, customers, addBooking, createInvoice, canAccess, addToast, t } = useApp();
  const availableStaff = React.useMemo(() => staff || [], [staff]);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [whatsAppData, setWhatsAppData] = useState({ name: '', phone: '', service: '' });
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [selectedPaymentBooking, setSelectedPaymentBooking] = useState<any>(null);

  // Form State
  const [isNewClientMode, setIsNewClientMode] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState(customers[0]?.id || '');
  const [selectedServiceId, setSelectedServiceId] = useState(services[0]?.id || '');
  const [selectedStaffId, setSelectedStaffId] = useState(availableStaff[0]?.id || '');
  const [bookingTime, setBookingTime] = useState('Tomorrow 11:00 AM');
  const [notes, setNotes] = useState('');

  // Auto-sync selection when data loads
  useEffect(() => {
    if (!selectedCustomerId && customers.length > 0) {
      setSelectedCustomerId(customers[0].id);
    }
    if (!selectedServiceId && services.length > 0) {
      setSelectedServiceId(services[0].id);
    }
    if (!selectedStaffId && availableStaff.length > 0) {
      setSelectedStaffId(availableStaff[0].id);
    }
  }, [customers, services, availableStaff, selectedCustomerId, selectedServiceId, selectedStaffId]);

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    let targetCustomerId = selectedCustomerId;
    let targetCustomerName = '';
    let targetCustomerPhone = '';

    if (isNewClientMode) {
      if (!newClientName.trim()) {
        addToast({ type: 'warning', title: 'Missing Name', message: 'Please enter customer name.' });
        return;
      }
      targetCustomerId = `cust-${Date.now()}`;
      targetCustomerName = newClientName.trim();
      targetCustomerPhone = newClientPhone.trim() || '+91 98000 00000';
    } else {
      const cust = customers.find((c) => c.id === selectedCustomerId) || customers[0];
      if (!cust) {
        addToast({ type: 'warning', title: 'Missing Details', message: 'Please select a customer.' });
        return;
      }
      targetCustomerId = cust.id;
      targetCustomerName = cust.name;
      targetCustomerPhone = cust.phone;
    }

    const srv = services.find((s) => s.id === selectedServiceId) || services[0];
    const stf = availableStaff.find((s) => s.id === selectedStaffId) || availableStaff[0];

    if (!srv) {
      addToast({ type: 'warning', title: 'Missing Service', message: 'Please select a service.' });
      return;
    }

    try {
      const created = await addBooking({
        customerId: targetCustomerId,
        customerName: targetCustomerName,
        customerPhone: targetCustomerPhone,
        serviceId: srv.id,
        serviceName: srv.name,
        staffId: stf.id,
        staffName: stf.name,
        totalAmount: srv.price,
        notes: notes || bookingTime,
      });

      setIsBookingModalOpen(false);
      setIsNewClientMode(false);
      setNewClientName('');
      setNewClientPhone('');

      // Seamlessly open Payment Link modal right after booking creation!
      if (created) {
        setSelectedPaymentBooking(created);
        setIsPaymentModalOpen(true);
      }
    } catch {
      // Conflict or failure toast notification handled in addBooking
    }
  };

  const handleGeneratePaymentLink = (booking: any) => {
    setSelectedPaymentBooking(booking);
    setIsPaymentModalOpen(true);
  };

  return (
    <div className="space-y-6 text-zinc-900 dark:text-zinc-100 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold font-display tracking-tight text-zinc-900 dark:text-white">
            {t('bookings.bookingsTitle', 'Smart Bookings & Staff Scheduling')}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {t('bookings.bookingsDesc', 'Manage appointment calendars, staff rosters, service catalog, and Razorpay payment links.')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {canAccess('bookings:write') ? (
            <button
              onClick={() => setIsBookingModalOpen(true)}
              className="w-full sm:w-auto px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-xl transition-all shadow-md flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{t('bookings.newBookingBtn', 'New Appointment')}</span>
            </button>
          ) : (
            <span className="text-xs text-zinc-400 font-mono px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
              Role: Restricted (Read Only)
            </span>
          )}
        </div>
      </div>

      {/* Service Catalog & Staff Rosters Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Service Catalog */}
        <div className="lg:col-span-2 bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Active Service Offerings</h3>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">{services.length} Services</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {services.map((srv) => (
              <div key={srv.id} className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 hover:border-emerald-500/40 transition-all flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-zinc-900 dark:text-white">{srv.name}</span>
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">₹{srv.price}</span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mb-2">{srv.description}</p>
                </div>
                <div className="flex items-center justify-between text-[10px] text-zinc-400 pt-2 border-t border-zinc-200 dark:border-zinc-700">
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {srv.durationMinutes} mins</span>
                  <span className="font-mono">{srv.category}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Staff Members Roster */}
        <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Staff Roster & Capacity</h3>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">{availableStaff.length} On Duty</span>
          </div>

          <div className="space-y-2.5">
            {availableStaff.map((staff) => (
              <div key={staff.id} className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 font-bold text-xs flex items-center justify-center">
                    {staff.name.charAt(0)}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-zinc-900 dark:text-white">{staff.name}</h4>
                    <p className="text-[10px] text-zinc-500 dark:text-zinc-400">{staff.role} · {staff.phone}</p>
                  </div>
                </div>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" title="Active"></span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Appointment Schedule List */}
      <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
          <h3 className="text-base font-bold text-zinc-900 dark:text-white">Scheduled Appointments ({bookings.length})</h3>
          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-mono">Live Roster</span>
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[640px]">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] text-zinc-400 uppercase">
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Service</th>
                <th className="py-3 px-4">Staff Member</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {bookings.map((bk) => (
                <tr key={bk.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/60 transition-colors">
                  <td className="py-3 px-4 font-semibold text-zinc-900 dark:text-white">
                    {bk.customerName}
                    <span className="block text-[10px] text-zinc-400 font-normal">{bk.customerPhone}</span>
                  </td>
                  <td className="py-3 px-4 font-medium text-zinc-700 dark:text-zinc-300">{bk.serviceName}</td>
                  <td className="py-3 px-4 text-zinc-500 dark:text-zinc-400">{bk.staffName}</td>
                  <td className="py-3 px-4">
                    <div className="flex flex-col gap-1 items-start">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        {bk.status}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                          bk.paymentStatus === 'PAID'
                            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/80 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                            : 'bg-amber-50 text-amber-600 dark:bg-amber-950/80 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                        }`}
                      >
                        {bk.paymentStatus === 'PAID' ? '● PAID' : '○ UNPAID'}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-bold text-emerald-600 dark:text-emerald-400 font-display">₹{bk.totalAmount}</td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => {
                          setWhatsAppData({
                            name: bk.customerName,
                            phone: bk.customerPhone,
                            service: bk.serviceName,
                          });
                          setIsWhatsAppModalOpen(true);
                        }}
                        className="px-2.5 py-1 bg-[#25D366]/10 text-[#25D366] hover:bg-[#25D366]/20 border border-[#25D366]/30 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                        title="Contact Customer on WhatsApp"
                      >
                        <MessageSquare className="w-3 h-3" />
                        <span>WhatsApp</span>
                      </button>
                      <button
                        onClick={() => handleGeneratePaymentLink(bk)}
                        className="px-2.5 py-1 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 rounded-lg text-[10px] font-bold transition-all border border-zinc-200 dark:border-zinc-700 flex items-center gap-1 cursor-pointer shadow-sm hover:border-emerald-500/50"
                        title="Generate & Share Razorpay Payment Link"
                      >
                        <CreditCard className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        <span>Payment Link</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Booking Cards */}
        <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
          {bookings.map((bk) => (
            <div key={bk.id} className="py-3.5 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-bold text-sm text-zinc-900 dark:text-white">{bk.customerName}</h4>
                  <p className="text-[11px] text-zinc-400 font-mono">{bk.customerPhone}</p>
                </div>
                <div className="text-right">
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm font-display">₹{bk.totalAmount}</span>
                  <div className="flex items-center gap-1 justify-end mt-1">
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                      {bk.status}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                        bk.paymentStatus === 'PAID'
                          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/80 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-amber-50 text-amber-600 dark:bg-amber-950/80 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                      }`}
                    >
                      {bk.paymentStatus === 'PAID' ? 'PAID' : 'UNPAID'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-2.5 bg-zinc-50 dark:bg-zinc-800/50 rounded-xl border border-zinc-200 dark:border-zinc-700/60 flex items-center justify-between text-[11px]">
                <div>
                  <span className="text-zinc-400 block text-[10px]">Service</span>
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">{bk.serviceName}</span>
                </div>
                <div className="text-right">
                  <span className="text-zinc-400 block text-[10px]">Staff</span>
                  <span className="text-zinc-600 dark:text-zinc-300 font-medium">{bk.staffName}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={() => {
                    setWhatsAppData({
                      name: bk.customerName,
                      phone: bk.customerPhone,
                      service: bk.serviceName,
                    });
                    setIsWhatsAppModalOpen(true);
                  }}
                  className="flex-1 py-2 bg-[#25D366]/10 text-[#25D366] hover:bg-[#25D366]/20 border border-[#25D366]/30 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>
                <button
                  onClick={() => handleGeneratePaymentLink(bk)}
                  className="flex-1 py-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 rounded-xl text-xs font-bold transition-all border border-zinc-200 dark:border-zinc-700 flex items-center justify-center gap-1.5 cursor-pointer shadow-sm hover:border-emerald-500/50"
                >
                  <CreditCard className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Payment Link</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Booking Modal */}
      {isBookingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
              <h3 className="text-base font-bold text-zinc-900 dark:text-white">Schedule New Appointment</h3>
              <button onClick={() => setIsBookingModalOpen(false)} className="text-zinc-400 hover:text-zinc-600 dark:hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBookingSubmit} className="space-y-4 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-zinc-700 dark:text-zinc-300">Customer</label>
                  <button
                    type="button"
                    onClick={() => setIsNewClientMode(!isNewClientMode)}
                    className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {isNewClientMode ? '← Choose Existing Customer' : '+ New / Walk-in Client'}
                  </button>
                </div>

                {isNewClientMode ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={newClientName}
                      onChange={(e) => setNewClientName(e.target.value)}
                      placeholder="Client Name *"
                      className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-medium"
                    />
                    <input
                      type="text"
                      value={newClientPhone}
                      onChange={(e) => setNewClientPhone(e.target.value)}
                      placeholder="Phone (+91...)"
                      className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-medium"
                    />
                  </div>
                ) : (
                  <select
                    value={selectedCustomerId || customers[0]?.id || ''}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-medium"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Select Service Offering</label>
                <select
                  value={selectedServiceId}
                  onChange={(e) => setSelectedServiceId(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — ₹{s.price} ({s.durationMinutes} mins)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Assigned Staff Member</label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                >
                  {availableStaff.map((stf) => (
                    <option key={stf.id} value={stf.id}>
                      {stf.name} ({stf.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Appointment Slot Time</label>
                <input
                  type="text"
                  value={bookingTime}
                  onChange={(e) => setBookingTime(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                  placeholder="e.g. Tomorrow 3:00 PM"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Special Client Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                  placeholder="Add specific preferences or instructions..."
                />
              </div>

              <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBookingModalOpen(false)}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold rounded-xl text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2.5 sm:py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-md text-center"
                >
                  Confirm Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WhatsApp Direct Chat & AI Draft Modal */}
      <WhatsAppDraftModal
        isOpen={isWhatsAppModalOpen}
        onClose={() => setIsWhatsAppModalOpen(false)}
        recipientName={whatsAppData.name}
        recipientPhone={whatsAppData.phone}
        serviceName={whatsAppData.service}
        onTrackClick={() => {
          fetch('/api/analytics/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              eventType: 'WHATSAPP_CLICK',
              referrerHost: typeof window !== 'undefined' ? window.location.hostname : '',
            }),
          }).catch(() => {});
        }}
      />

      {/* Razorpay Payment Link & Simulation Modal */}
      <PaymentLinkModal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false);
          setSelectedPaymentBooking(null);
        }}
        booking={selectedPaymentBooking}
      />
    </div>
  );
}
