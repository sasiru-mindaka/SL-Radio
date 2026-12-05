document.addEventListener('DOMContentLoaded', () => {
    // === 1. DOM Element References ===
    const radioPlayer = document.getElementById('radio-player');
    const playPauseBtn = document.getElementById('play-pause-btn');
    const playIcon = document.getElementById('play-icon');
    const volumeSlider = document.getElementById('volume-slider');
    const volumeIcon = document.getElementById('volume-icon');
    const channelGrid = document.getElementById('channel-grid');
    const channelItems = document.querySelectorAll('.channel-item');
    const playerBar = document.getElementById('player-bar');
    const playerLogo = document.getElementById('player-logo');
    const currentChannelName = document.getElementById('current-channel-name');
    const trackStatus = document.getElementById('track-status');
    const searchInput = document.getElementById('search-input');
    
    const messageOverlay = document.getElementById('message-overlay');
    const messageBox = document.getElementById('message-box');
    const messageActions = document.getElementById('message-actions');
    
    const defaultLogoUrl = playerLogo.src;

    let currentPlayingChannel = null;
    let isPlaying = false;
    let currentChannelUrl = '';
    let currentChannelNameText = '';
    let currentChannelLogo = '';
    
    // === 2. Initial Volume Setup ===
    radioPlayer.volume = volumeSlider.value / 100;
    updateVolumeIcon(volumeSlider.value);

    // === 3. Utility Functions ===

    function hideMessage() {
        messageOverlay.classList.remove('visible');
        messageBox.style.backgroundColor = 'var(--color-surface)';
        messageActions.innerHTML = '';
    }
    
    /**
     * Reset Player UI
     */
    function resetPlayerUI() {
        hideMessage();
        playPauseBtn.disabled = true;
        trackStatus.textContent = 'Select a channel...';
        
        if (currentPlayingChannel) {
            currentPlayingChannel.classList.remove('playing');
            currentPlayingChannel = null;
        }
        
        isPlaying = false;
        playIcon.classList.replace('fa-pause','fa-play');
        playerLogo.src = defaultLogoUrl;
        currentChannelName.textContent = 'SL Radio';
        playerBar.classList.remove('visible');
    }

    /**
     * Stop Stream Attempt
     */
    function stopStreamAttempt() {
        if (radioPlayer) {
            radioPlayer.pause();
            radioPlayer.removeAttribute('src'); 
            radioPlayer.load();
        }
        resetPlayerUI();
    }

    /**
     * Show Message
     */
    function showMessage(type, message) {
        messageBox.innerHTML = '';
        messageActions.innerHTML = '';

        const p = document.createElement('p');
        p.textContent = message;
        
        if (type === 'loading') {
            const spinnerDiv = document.createElement('div');
            spinnerDiv.classList.add('spinner');
            messageBox.appendChild(spinnerDiv);
            
            const stopBtn = document.createElement('button');
            stopBtn.textContent = 'Cancel';
            stopBtn.classList.add('cancel-btn');
            stopBtn.setAttribute('data-action', 'stop'); 
            messageActions.appendChild(stopBtn);

        } else if (type === 'error' || type === 'offline') {
            const icon = document.createElement('i');
            icon.classList.add('fas', 'fa-exclamation-triangle');
            messageBox.appendChild(icon);
            messageBox.style.backgroundColor = '#cc3333';
            
            const okBtn = document.createElement('button');
            okBtn.textContent = 'OK';
            okBtn.setAttribute('data-action', 'close-error'); 
            messageActions.appendChild(okBtn);

        } else if (type === 'online') {
            const icon = document.createElement('i');
            icon.classList.add('fas', 'fa-wifi');
            messageBox.appendChild(icon);
            
            setTimeout(() => {
                hideMessage();
            }, 1500);
        }
        
        messageBox.appendChild(p);
        if (messageActions.childElementCount > 0) {
            messageBox.appendChild(messageActions);
        }
        messageOverlay.classList.add('visible');
    }

    // === 4. Radio Playback Logic with Live Stream ===

    /**
     * Play Stream - Always starts fresh live stream
     */
    function playStream(url, channelName, logoPath) {
        if (!navigator.onLine) {
            showMessage('offline', 'No internet connection.');
            return;
        }
        
        showMessage('loading', `${channelName} Connecting...`); 
        
        // UI updates
        if (currentPlayingChannel) {
            currentPlayingChannel.classList.remove('playing');
        }
        const newChannelItem = Array.from(channelItems).find(el => el.getAttribute('data-name') === channelName);
        if (newChannelItem) {
            newChannelItem.classList.add('playing');
            currentPlayingChannel = newChannelItem;
        }

        currentChannelName.textContent = channelName;
        playerLogo.src = logoPath;
        playerBar.classList.add('visible');
        trackStatus.textContent = 'Connecting...';
        
        // Save current channel info
        currentChannelUrl = url;
        currentChannelNameText = channelName;
        currentChannelLogo = logoPath;
        
        // For radio streams, always load fresh stream
        radioPlayer.src = url;
        radioPlayer.load();

        // Some dead/unreachable streams never fire an error event - they just
        // hang on "Connecting...". Give up after 15s so the user isn't stuck.
        const connectTimeoutId = setTimeout(() => {
            if (!isPlaying) {
                console.warn('Connection timed out for', channelName);
                stopStreamAttempt();
                showMessage('error', `${channelName} connection timed out. Can be offline.`);
            }
        }, 15000);

        const playPromise = radioPlayer.play();

        if (playPromise !== undefined) {
            playPromise.then(() => {
                // Playback started successfully
                clearTimeout(connectTimeoutId);
                isPlaying = true;
                playIcon.classList.replace('fa-play','fa-pause');
                playPauseBtn.disabled = false;
                hideMessage(); 
                trackStatus.textContent = 'Broadcasting live...';
            })
            .catch(error => {
                clearTimeout(connectTimeoutId);
                if (error.name === 'AbortError' || error.message.includes('interrupted')) {
                    console.log('Playback aborted by user action.');
                    resetPlayerUI(); 
                } else {
                    console.error("Playback Error:", error);
                    stopStreamAttempt();
                    showMessage('error', `The stream cannot be played.${channelName} Can be offline.`);
                }
            });
        }
    }
    
    /**
     * Toggle Play/Pause for live radio streams
     */
    function togglePlayPause() {
        // If no channel is selected, do nothing
        if (!currentChannelUrl) return;
        
        if (isPlaying) {
            // Pause the stream
            radioPlayer.pause();
            isPlaying = false;
            playIcon.classList.replace('fa-pause', 'fa-play');
            trackStatus.textContent = 'Paused';
            
            if (currentPlayingChannel) {
                currentPlayingChannel.classList.remove('playing');
            }
        } else {
            // For radio streams, restart the stream when resuming
            showMessage('loading', `${currentChannelNameText} Reconnecting...`);
            
            // Create a new stream URL with timestamp to prevent caching
            const streamUrl = currentChannelUrl + (currentChannelUrl.includes('?') ? '&' : '?') + 
                            '_t=' + new Date().getTime();
            
            radioPlayer.src = streamUrl;
            radioPlayer.load();
            
            radioPlayer.play().then(() => {
                isPlaying = true;
                playIcon.classList.replace('fa-play', 'fa-pause');
                trackStatus.textContent = 'Broadcasting live...';
                hideMessage();
                
                if (currentPlayingChannel) {
                    currentPlayingChannel.classList.add('playing');
                }
            }).catch(e => {
                console.error("Failed to resume stream:", e);
                stopStreamAttempt();
                showMessage('error', `Unable to re-stream. Channel may be offline.`);
            });
        }
    }
    
    /**
     * Play a fresh stream (always live)
     */
    function playFreshStream() {
        if (!currentChannelUrl) return;
        
        showMessage('loading', `${currentChannelNameText} Connecting...`);
        
        // Add timestamp to prevent caching
        const streamUrl = currentChannelUrl + (currentChannelUrl.includes('?') ? '&' : '?') + 
                         '_t=' + new Date().getTime();
        
        radioPlayer.src = streamUrl;
        radioPlayer.load();
        
        radioPlayer.play().then(() => {
            isPlaying = true;
            playIcon.classList.replace('fa-play', 'fa-pause');
            trackStatus.textContent = 'Broadcasting live...';
            hideMessage();
            
            if (currentPlayingChannel) {
                currentPlayingChannel.classList.add('playing');
            }
        }).catch(e => {
            console.error("Failed to play fresh stream:", e);
            stopStreamAttempt();
            showMessage('error', `The stream cannot be played.`);
        });
    }

    // === 5. Event Listeners ===

    // 5.1 Channel Click Listener
    channelGrid.addEventListener('click', (e) => {
        const item = e.target.closest('.channel-item');
        if (item) {
            const url = item.getAttribute('data-stream-url');
            const name = item.getAttribute('data-name');
            const logo = item.getAttribute('data-logo');

            if (url && name) {
                playStream(url, name, logo);
            }
        }
    });

    // 5.2 Message Box Buttons
    messageOverlay.addEventListener('click', (e) => {
        const button = e.target.closest('button[data-action]');
        if (button) {
            const action = button.getAttribute('data-action');
            if (action === 'stop') {
                stopStreamAttempt();
            } else if (action === 'close-error') {
                hideMessage();
            }
        }
    });

    // 5.3 Play/Pause Button - Now always plays live stream
    playPauseBtn.addEventListener('click', togglePlayPause);

    // 5.4 Volume Control
    volumeSlider.addEventListener('input', () => {
        const volumeLevel = volumeSlider.value / 100;
        radioPlayer.volume = volumeLevel;
        updateVolumeIcon(volumeSlider.value);
    });

    function updateVolumeIcon(volume) {
        if (volume == 0) {
            volumeIcon.className = 'fas fa-volume-mute';
        } else if (volume < 50) {
            volumeIcon.className = 'fas fa-volume-down';
        } else {
            volumeIcon.className = 'fas fa-volume-up';
        }
    }

    // 5.5 Search + Language Filter (combined)
    const langFilterButtons = document.querySelectorAll('.lang-filter-btn');
    let currentLangFilter = 'all';

    function applyFilters() {
        const searchTerm = searchInput.value.toLowerCase().trim();
        channelItems.forEach(item => {
            const channelName = item.getAttribute('data-name').toLowerCase();
            const channelLang = item.getAttribute('data-lang') || 'si';
            const matchesSearch = channelName.includes(searchTerm);
            const matchesLang = currentLangFilter === 'all' || channelLang === currentLangFilter;
            if (matchesSearch && matchesLang) {
                item.classList.remove('hidden');
            } else {
                item.classList.add('hidden');
            }
        });
    }

    searchInput.addEventListener('input', applyFilters);

    langFilterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            langFilterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentLangFilter = btn.getAttribute('data-lang');
            applyFilters();
        });
    });

    // 5.6 Audio Stream Error Listener
    radioPlayer.addEventListener('error', (e) => {
        if (!radioPlayer.getAttribute('src')) return; 

        console.error("Audio playback error event:", e.target.error.code);
        stopStreamAttempt();
        showMessage('error', 'The stream cannot be retrieved. The channel may be offline.');
    });
    
    // 5.7 When audio ends (for some streams), auto-restart
    radioPlayer.addEventListener('ended', () => {
        if (currentChannelUrl && isPlaying) {
            // Auto-restart the stream
            setTimeout(() => {
                playFreshStream();
            }, 1000);
        }
    });

    // 5.8 Network Status
    window.addEventListener('online', () => {
        showMessage('online', 'Internet connection available.');
        playPauseBtn.disabled = false;
        
        // Auto-reconnect if we were playing
        if (currentChannelUrl && isPlaying) {
            setTimeout(() => {
                playFreshStream();
            }, 2000);
        }
    });

    window.addEventListener('offline', () => {
        stopStreamAttempt();
        showMessage('offline', 'The internet connection was disconnected.');
    });
    
    // 5.9 Add refresh button functionality (optional)
    // You can add a refresh button in your HTML and connect it to playFreshStream()
    
    // Initial Load Check
    if (!navigator.onLine) {
        showMessage('offline', 'Please check the internet connection.');
        playPauseBtn.disabled = true;
    }

});