// Email signup ("Pin me up") on every page, and the message shown after someone clicks the
// confirmation link in their email. Uses event delegation, because wall.js swaps pages in place.
(function () {
  const API_URL = window.WDID_API || 'https://wdid-api-production.up.railway.app';

  document.addEventListener('submit', async event => {
    const form = event.target.closest('.signup-form');
    if (!form) return;
    event.preventDefault();
    const message = form.parentElement.querySelector('.signup-message');
    const button = form.querySelector('button');
    const email = form.email.value.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      message.textContent = 'Please enter a valid email address.';
      form.email.focus();
      return;
    }

    button.disabled = true;
    message.textContent = 'Pinning you up…';
    try {
      const response = await fetch(`${API_URL}/api/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source: form.dataset.source, website: form.website.value })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
      form.reset();
      message.textContent = data.confirmRequired
        ? 'Almost done! Check your inbox and click the link to confirm.'
        : "You're on the list!";
      if (window.gtag) gtag('event', 'sign_up', { method: 'email', source: form.dataset.source });
    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  // ?subscribed=... comes back from the confirmation link
  const status = new URLSearchParams(location.search).get('subscribed');
  const notes = {
    confirmed: "You're in! Look for a prompt in your inbox tomorrow morning.",
    invalid: "That confirmation link didn't work. Try signing up again.",
    error: 'Something went wrong confirming your email. Please try again.'
  };
  const toast = document.getElementById('toast');
  if (notes[status] && toast) {
    toast.textContent = notes[status];
    toast.hidden = false;
    setTimeout(() => { toast.hidden = true; }, 6000);
    history.replaceState(null, '', location.pathname + location.hash);
  }
})();
