(function () {
  'use strict';

  function initBillingPage() {
    const root = document.querySelector('.bl-content');
    if (!root || root.dataset.billingBound === 'true') return;
    root.dataset.billingBound = 'true';

    const razorpayLink = root.dataset.razorpayLink || 'https://razorpay.me/@aashutoshkumarbhardwaj';
    let activeCycle = root.dataset.billingCycle === 'annual' ? 'annual' : 'monthly';
    let selectedPlan = null;

    const rzpDialog = document.getElementById('bl-razorpay-dialog');
    const taxDialog = document.getElementById('bl-tax-dialog');
    const toast = document.getElementById('bl-toast');
    let toastTimer = null;

    const csrf = () => document.querySelector('meta[name="csrf-token"]')?.content || '';

    function showToast(msg) {
      if (!toast) return;
      toast.textContent = msg;
      toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.hidden = true; }, 3600);
    }

    function updateCycleUi() {
      document.querySelectorAll('[data-cycle]').forEach((btn) => {
        const active = btn.dataset.cycle === activeCycle;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      document.querySelectorAll('[data-plan-price]').forEach((el) => {
        const val = Number(activeCycle === 'annual' ? el.dataset.annual : el.dataset.monthly) || 0;
        el.textContent = `₹${val.toLocaleString('en-IN')}`;
      });
      document.querySelectorAll('[data-plan-annual-note]').forEach((note) => {
        const planId = note.dataset.planAnnualNote;
        note.hidden = activeCycle !== 'annual' || planId === 'starter';
      });
    }

    document.querySelectorAll('[data-cycle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCycle = btn.dataset.cycle === 'annual' ? 'annual' : 'monthly';
        updateCycleUi();
      });
    });

    document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', () => btn.closest('dialog')?.close());
    });

    // Select Plan / Upgrade via Razorpay
    document.querySelectorAll('[data-select-plan]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const planId = btn.dataset.selectPlan;
        if (planId === 'starter') {
          btn.disabled = true;
          try {
            const res = await fetch('/api/billing/plan', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf() },
              body: JSON.stringify({ planId: 'starter', billingCycle: 'monthly' }),
            });
            const payload = await res.json();
            if (!res.ok || !payload.success) throw new Error(payload.message || 'Could not update plan.');
            showToast('Switched to Starter (Free). Reloading…');
            setTimeout(() => window.location.reload(), 650);
          } catch (err) {
            showToast(err.message || 'Could not switch plan.');
            btn.disabled = false;
          }
          return;
        }

        const monthly = Number(btn.dataset.monthly) || 199;
        const annualTotal = Number(btn.dataset.annualTotal) || 1908;
        const amount = activeCycle === 'annual' ? annualTotal : monthly;
        selectedPlan = { id: planId, name: btn.dataset.planName || 'Creator Pro', amount };

        document.getElementById('bl-rzp-plan-name').textContent = selectedPlan.name;
        document.getElementById('bl-rzp-cycle').textContent = activeCycle === 'annual' ? 'Annual (-20%)' : 'Monthly';
        document.getElementById('bl-rzp-amount').textContent = `₹${amount.toLocaleString('en-IN')}`;
        const openBtn = document.getElementById('bl-rzp-open-btn');
        if (openBtn) openBtn.href = razorpayLink;
        document.getElementById('bl-payment-ref').value = '';
        document.getElementById('bl-rzp-status').textContent = '';
        rzpDialog?.showModal();
      });
    });

    // Manage Subscription button opens Creator Pro / Razorpay info
    document.getElementById('bl-manage-btn')?.addEventListener('click', () => {
      const targetBtn = document.querySelector('[data-select-plan="creator_pro"]') || document.querySelector('[data-select-plan="agency_scale"]');
      if (targetBtn) targetBtn.click();
      else window.open(razorpayLink, '_blank', 'noopener,noreferrer');
    });

    // Record Razorpay payment reference & generate invoice
    document.getElementById('bl-record-payment-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!selectedPlan) return;
      const statusEl = document.getElementById('bl-rzp-status');
      const submitBtn = document.getElementById('bl-confirm-payment-btn');
      const paymentRef = document.getElementById('bl-payment-ref').value.trim();

      submitBtn.disabled = true;
      statusEl.textContent = 'Recording payment & generating GST invoice…';
      try {
        const res = await fetch('/api/billing/plan', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf() },
          body: JSON.stringify({ planId: selectedPlan.id, billingCycle: activeCycle, paymentRef }),
        });
        const payload = await res.json();
        if (!res.ok || !payload.success) throw new Error(payload.message || 'Could not record payment.');
        rzpDialog?.close();
        showToast(payload.message || 'Plan activated!');
        setTimeout(() => window.location.reload(), 800);
      } catch (err) {
        statusEl.textContent = err.message || 'Could not record payment.';
      } finally {
        submitBtn.disabled = false;
      }
    });

    // Edit Tax Info
    document.getElementById('bl-edit-tax-btn')?.addEventListener('click', () => {
      document.getElementById('bl-tax-status').textContent = '';
      taxDialog?.showModal();
    });

    document.getElementById('bl-tax-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById('bl-tax-status');
      const saveBtn = document.getElementById('bl-tax-save-btn');
      saveBtn.disabled = true;
      statusEl.textContent = 'Saving…';
      try {
        const res = await fetch('/api/billing/tax-info', {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf() },
          body: JSON.stringify({
            billingName: document.getElementById('bl-tax-name').value.trim(),
            billingEmail: document.getElementById('bl-tax-email').value.trim(),
            gstin: document.getElementById('bl-tax-gstin').value.trim(),
          }),
        });
        const payload = await res.json();
        if (!res.ok || !payload.success) throw new Error(payload.message || 'Could not save tax info.');
        document.getElementById('bl-tax-email-val').textContent = payload.data.billingEmail || 'Not set';
        document.getElementById('bl-tax-gstin-val').textContent = payload.data.gstin || 'Not provided';
        taxDialog?.close();
        showToast('Billing & GST tax details saved.');
      } catch (err) {
        statusEl.textContent = err.message || 'Could not save tax info.';
      } finally {
        saveBtn.disabled = false;
      }
    });

    updateCycleUi();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBillingPage, { once: true });
  } else {
    initBillingPage();
  }
})();
