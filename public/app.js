// API Configuration
// The server sets window.WDID_API; the fallback is production
const API_URL = window.WDID_API || 'https://wdid-api-production.up.railway.app';

// State
let currentDailyPrompt = null;
let currentRandomPrompt = null;
let currentDailyHashtag = null;

// Generate random tilt for prompt card
function getRandomTilt() {
    return (Math.random() * 4) - 2; // Random between -2 and +2 degrees
}

// Generate random background color (WCAG AA compliant)
function generateBackgroundColor() {
    const colors = [
        '#2563EB', '#7C3AED', '#DB2777', '#DC2626', '#EA580C',
        '#D97706', '#059669', '#0891B2', '#4F46E5', '#9333EA',
        '#C026D3', '#E11D48', '#F59E0B', '#10B981', '#06B6D4'
    ];
    return colors[Math.floor(Math.random() * colors.length)];
}


// View Navigation
function showView(viewName) {
    // Past prompts have their own page now
    if (viewName === 'archive') {
        window.location.href = '/archive';
        return;
    }

    // Hide all views
    document.querySelectorAll('.view').forEach(view => {
        view.classList.remove('active');
    });
    
    // Show selected view
    document.getElementById(`${viewName}-view`).classList.add('active');
    
    // Apply background color for the current view
    if (viewName === 'daily' && currentDailyPrompt) {
        const bgColor = currentDailyPrompt.background_color || currentDailyPrompt.backgroundColor;
        if (bgColor) {
            document.body.style.backgroundColor = bgColor;
        }
    } else if (viewName === 'random' && currentRandomPrompt) {
        const bgColor = currentRandomPrompt.background_color || currentRandomPrompt.backgroundColor;
        if (bgColor) {
            document.body.style.backgroundColor = bgColor;
        }
    }
    
    if (viewName === 'random') {
        const container = document.getElementById('random-prompt');
        if (!currentRandomPrompt) {
            generateRandom();
        }
    }
}


// Load Daily Prompt
async function loadDailyPrompt() {
    const container = document.getElementById('daily-prompt');
    // No loading message here: the server already put today's prompt in the
    // page (or the "Loading" text, if it couldn't reach the API)
    container.classList.add('loading');

    try {
        const response = await fetch(`${API_URL}/api/daily`);
        const data = await response.json();
        
        if (response.ok) {
            currentDailyPrompt = data;
            displayPrompt(data, 'daily-prompt');
            
            // Update hashtag link
            const hashtagLink = document.getElementById('daily-hashtag');
            // Always use the hashtag from the API (derived from Eastern Time)
            // Never fall back to browser local time — it may be a different date
            const hashtag = data.hashtag || '#WDID';
            currentDailyHashtag = hashtag;  // Store for share function
            hashtagLink.textContent = `See ${hashtag} art on Cara`;
            hashtagLink.href = `https://cara.app/search?q=${encodeURIComponent(hashtag.replace('#', ''))}`;
            hashtagLink.style.display = 'block';
        } else {
            container.querySelector('.prompt-content').innerHTML = `
                <div style="color: var(--coral); font-size: 1.2rem;">
                    No prompt yet today!<br>
                    <small style="font-size: 0.8rem;">Check back at midnight</small>
                </div>
            `;
            // Hide hashtag if no prompt
            document.getElementById('daily-hashtag').style.display = 'none';
        }
    } catch (error) {
        container.querySelector('.prompt-content').innerHTML = `
            <div style="color: var(--coral); font-size: 1.2rem;">
                Oops! Couldn't load today's prompt.
            </div>
        `;
        console.error('Error loading daily prompt:', error);
        // Hide hashtag on error
        document.getElementById('daily-hashtag').style.display = 'none';
    } finally {
        container.classList.remove('loading');
    }
}

// Helper function to format date for hashtag (YYMMDD)
function formatDate(date) {
    const year = String(date.getFullYear()).slice(-2);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return year + month + day;
}

// Generate Random Prompt
async function generateRandom() {
    // Close mobile settings menu
    const controls = document.getElementById('controls-section');
    if (controls.classList.contains('mobile-visible')) {
        controls.classList.remove('mobile-visible');
    }
    
    const container = document.getElementById('random-prompt');
    
    container.classList.add('loading');
    container.querySelector('.prompt-content').innerHTML = '<div class="loader">Generating prompt...</div>';
    
    const includeScene = document.getElementById('includeScene').checked;
    const vibe = document.getElementById('mood').value;
    const animalRarity = document.getElementById('animalRarity').value;
    const objectRarity = document.getElementById('objectRarity').value;
    
    // Build filters object
    const filters = {};
    if (vibe !== 'none') {
        filters.vibe = vibe;
    }
    filters.animalRarity = animalRarity;
    filters.objectRarity = objectRarity;
    
    try {
        const response = await fetch(`${API_URL}/api/random`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ includeScene, filters })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            currentRandomPrompt = data;
            displayPrompt(data, 'random-prompt');
        } else {
            container.querySelector('.prompt-content').innerHTML = `
                <div style="color: var(--coral); font-size: 1.2rem;">
                    Couldn't generate prompt. Try different filters!
                </div>
            `;
        }
    } catch (error) {
        container.querySelector('.prompt-content').innerHTML = `
            <div style="color: var(--coral); font-size: 1.2rem;">
                Oops! Something went wrong.
            </div>
        `;
        console.error('Error generating random prompt:', error);
    } finally {
        container.classList.remove('loading');
    }
}

// Display Prompt with colored, clickable words
function displayPrompt(data, containerId) {
    const container = document.getElementById(containerId);
    const contentDiv = container.querySelector('.prompt-content');
    
    // Apply background color to body
    const bgColor = data.background_color || data.backgroundColor || generateBackgroundColor();
    document.body.style.backgroundColor = bgColor;
    
    // Apply random tilt to card
    const tilt = getRandomTilt();
    container.style.transform = `rotate(${tilt}deg)`;
    
    // Words from database that should be clickable and colored
    const dbWords = {
        adjective: data.adjective,
        subject: data.subject,
        action: data.action,
        item: data.item,
        scene: data.scene
    };
    
    // Title Case the prompt for card display
    // (Share function grabs textContent and lowercases it separately)
    function toTitleCase(str) {
        return str.replace(/\b\w/g, c => c.toUpperCase());
    }
    let promptHTML = toTitleCase(data.prompt);
    
    // Replace each database word with colored, clickable span
    Object.entries(dbWords).forEach(([category, word]) => {
        if (word) {
            // Escape special regex characters and make case-insensitive
            const escapedWord = word.replace(/[.*+?^${}()|[\]\\]/g, (match) => '\\' + match);
            const regex = new RegExp(`\\b(${escapedWord})\\b`, 'gi');
            promptHTML = promptHTML.replace(regex, `<span class="clickable-word word-${category}" onclick="searchWord('$1')">$1</span>`);
        }
    });
    
    contentDiv.innerHTML = promptHTML;
}


// Search word on Google Images
function searchWord(word) {
    window.open(`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(word)}`, '_blank');
}

// Share Prompt
async function sharePrompt(type) {
    const promptElement = type === 'daily' 
    ? document.querySelector('#daily-prompt .prompt-content')
    : document.querySelector('#random-prompt .prompt-content');
    
    if (!promptElement) {
        console.log('Prompt element not found');
        return;
    }
    
    let promptText = promptElement.textContent.trim();
    
    if (!promptText || promptText === 'Loading today\'s prompt...' || promptText === 'Loading prompt...') {
        showMessage('Wait for prompt to load');
        return;
    }
    
    // Card displays Title Case, but share text needs sentence case
    promptText = promptText.toLowerCase();
    
    // Different share text for daily vs random
    // The daily prompt links to its own page, which has a share image
    const shareUrl = type === 'daily' && currentDailyPrompt?.date
    ? `https://whatdoidraw.com/prompt/${String(currentDailyPrompt.date).split('T')[0]}`
    : 'https://whatdoidraw.com';

    const shareText = type === 'daily'
    ? `Today you should draw ${promptText}. \u270F\uFE0F ${currentDailyHashtag || '#WDID'}`
    : `Can you draw ${promptText}? \u270F\uFE0F #WDID`;
    
    // Try native share first (mobile)
    if (navigator.share) {
        try {
            await navigator.share({
                text: shareText,
                url: shareUrl
            });
        } catch (err) {
            // User cancelled or share panel closed — that's fine, do nothing
            if (err.name !== 'AbortError') {
                console.log('Share dismissed:', err.name);
            }
        }
    } else {
        // No native share (desktop browsers) — copy to clipboard instead
        copyToClipboard(`${shareText}\n\n${shareUrl}`);
    }
}

function showMessage(text) {
    // Create message element
    const message = document.createElement('div');
    message.textContent = text;
    message.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: #2e2e2e;
        color: white;
        padding: 1rem 2rem;
        border-radius: 10px;
        font-weight: 700;
        z-index: 10000;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    `;
    
    document.body.appendChild(message);
    
    setTimeout(() => {
        message.remove();
    }, 2000);
}

function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showMessage('Copied to clipboard!');
    }).catch(err => {
        console.error('Failed to copy:', err);
        showMessage('Failed to copy');
    });
}


// Toggle mobile settings visibility
function toggleMobileSettings() {
    const controls = document.getElementById('controls-section');
    
    if (controls.classList.contains('mobile-visible')) {
        controls.classList.remove('mobile-visible');
    } else {
        controls.classList.add('mobile-visible');
    }
}


// ============================================
// BUTTON WIRING
// ============================================

// Wait for DOM to be fully loaded before wiring up buttons
document.addEventListener('DOMContentLoaded', () => {

// Daily view buttons
const dailyRandomBtn = document.querySelector('#daily-view .random-button');
if (dailyRandomBtn) {
    dailyRandomBtn.addEventListener('click', () => {
        // showView generates the first idea; after that, get a fresh one
        const hadPrompt = Boolean(currentRandomPrompt);
        showView('random');
        if (hadPrompt) generateRandom();
    });
}

// Daily view action buttons (archive + share)
const dailyActionBtns = document.querySelectorAll('#daily-view .action-buttons .icon-btn');
dailyActionBtns.forEach(btn => {
    const icon = btn.querySelector('.material-symbols-outlined')?.textContent.trim();
    if (icon === 'history') {
        btn.addEventListener('click', () => showView('archive'));
    } else if (icon === 'share') {
        btn.addEventListener('click', () => sharePrompt('daily'));
    }
});

// Random view buttons
const randomGenerateBtn = document.querySelector('#random-view .random-button');
if (randomGenerateBtn) {
    randomGenerateBtn.addEventListener('click', () => generateRandom());
}

// Random view action buttons (today + archive + share)
const randomActionBtns = document.querySelectorAll('#random-view .action-buttons .icon-btn');
randomActionBtns.forEach(btn => {
    const icon = btn.querySelector('.material-symbols-outlined')?.textContent.trim();
    if (icon === 'today') {
        btn.addEventListener('click', () => showView('daily'));
    } else if (icon === 'history') {
        btn.addEventListener('click', () => showView('archive'));
    } else if (icon === 'share') {
        btn.addEventListener('click', () => sharePrompt('random'));
    }
});

// Mobile settings toggle
const mobileToggle = document.querySelector('.mobile-settings-toggle');
if (mobileToggle) {
    mobileToggle.addEventListener('click', () => toggleMobileSettings());
} else {
    console.warn('Mobile settings toggle button not found');
}

}); // End DOMContentLoaded

// ============================================
// INITIALIZE
// ============================================
loadDailyPrompt();

// Auto-generate random prompt when on random view
if (window.location.hash === '#random') {
    showView('random');
    generateRandom();
}

// Subtle bounce animation for prompt buttons
function animatePromptButton() {
    const dailyButton = document.querySelector('#daily-view .random-button');
    const randomButton = document.querySelector('#random-view .random-button');
    
    // Bounce daily button if on daily view
    if (dailyButton && document.getElementById('daily-view').classList.contains('active')) {
        dailyButton.classList.add('bounce');
        setTimeout(() => dailyButton.classList.remove('bounce'), 600);
    }
    
    // Bounce random button if on random view
    if (randomButton && document.getElementById('random-view').classList.contains('active')) {
        randomButton.classList.add('bounce');
        setTimeout(() => randomButton.classList.remove('bounce'), 600);
    }
}

// Test bounce immediately after 2 seconds, then every 8 seconds
setTimeout(animatePromptButton, 2000);
setInterval(animatePromptButton, 8000);
