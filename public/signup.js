// Email signup form (in the footer of every page) and the message shown
// after someone clicks the confirmation link in their email.
(function () {
    const API_URL = window.WDID_API || 'https://wdid-api-production.up.railway.app';

    document.querySelectorAll('.signup-form').forEach(form => {
        const message = form.parentElement.querySelector('.signup-message');
        const button = form.querySelector('button');

        form.addEventListener('submit', async event => {
            event.preventDefault();
            const email = form.email.value.trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                message.textContent = 'Please enter a valid email address.';
                form.email.focus();
                return;
            }

            button.disabled = true;
            message.textContent = 'Signing you up...';
            try {
                const response = await fetch(`${API_URL}/api/subscribe`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email,
                        source: form.dataset.source,
                        website: form.website.value
                    })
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
    });

    // ?subscribed=... comes back from the confirmation link
    const status = new URLSearchParams(window.location.search).get('subscribed');
    const notes = {
        confirmed: "You're in! Look for a prompt in your inbox tomorrow morning.",
        invalid: "That confirmation link didn't work. Try signing up again.",
        error: 'Something went wrong confirming your email. Please try again.'
    };
    if (notes[status]) {
        const toast = document.createElement('div');
        toast.className = 'site-toast';
        toast.setAttribute('role', 'status');
        toast.textContent = notes[status];
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 6000);
        history.replaceState(null, '', window.location.pathname + window.location.hash);
    }
})();
