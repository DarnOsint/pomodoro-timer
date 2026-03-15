(function () {
    'use strict';

    // --- DOM Elements ---
    const minutesEl = document.getElementById('minutes');
    const secondsEl = document.getElementById('seconds');
    const startBtn = document.getElementById('startBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    const resetBtn = document.getElementById('resetBtn');
    const sessionCountEl = document.getElementById('sessionCount');
    const taskInput = document.getElementById('taskInput');
    const workDurationInput = document.getElementById('workDuration');
    const shortBreakDurationInput = document.getElementById('shortBreakDuration');
    const longBreakDurationInput = document.getElementById('longBreakDuration');
    const historyList = document.getElementById('historyList');
    const totalSessionsEl = document.getElementById('totalSessions');
    const clearHistoryBtn = document.getElementById('clearHistoryBtn');
    const progressCircle = document.querySelector('.progress-ring__circle');
    const modeTabs = document.querySelectorAll('.mode-tab');
    const appEl = document.querySelector('.app');

    // --- Constants ---
    const CIRCUMFERENCE = 2 * Math.PI * 120; // r=120
    const STORAGE_KEY = 'pomodoroHistory';

    // --- State ---
    let currentMode = 'work'; // 'work' | 'shortBreak' | 'longBreak'
    let totalSeconds = 25 * 60;
    let remainingSeconds = totalSeconds;
    let timerInterval = null;
    let isRunning = false;
    let sessionsCompleted = 0;

    // --- Audio ---
    function playCompletionSound() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
            notes.forEach(function (freq, i) {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.value = freq;
                gain.gain.setValueAtTime(0, ctx.currentTime + i * 0.15);
                gain.gain.linearRampToValueAtTime(0.3, ctx.currentTime + i * 0.15 + 0.05);
                gain.gain.linearRampToValueAtTime(0, ctx.currentTime + i * 0.15 + 0.3);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(ctx.currentTime + i * 0.15);
                osc.stop(ctx.currentTime + i * 0.15 + 0.35);
            });
        } catch (e) {
            // Audio not supported, fail silently
        }
    }

    // --- Timer Logic ---
    function getDurationForMode(mode) {
        switch (mode) {
            case 'work':
                return (parseInt(workDurationInput.value, 10) || 25) * 60;
            case 'shortBreak':
                return (parseInt(shortBreakDurationInput.value, 10) || 5) * 60;
            case 'longBreak':
                return (parseInt(longBreakDurationInput.value, 10) || 15) * 60;
            default:
                return 25 * 60;
        }
    }

    function updateDisplay() {
        var mins = Math.floor(remainingSeconds / 60);
        var secs = remainingSeconds % 60;
        minutesEl.textContent = String(mins).padStart(2, '0');
        secondsEl.textContent = String(secs).padStart(2, '0');

        // Update progress ring
        var progress = remainingSeconds / totalSeconds;
        var offset = CIRCUMFERENCE * (1 - progress);
        progressCircle.style.strokeDashoffset = offset;

        // Update page title
        document.title = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0') + ' - Pomodoro Timer';
    }

    function setMode(mode) {
        currentMode = mode;
        appEl.setAttribute('data-mode', mode);

        modeTabs.forEach(function (tab) {
            tab.classList.toggle('active', tab.dataset.mode === mode);
        });

        stopTimer();
        totalSeconds = getDurationForMode(mode);
        remainingSeconds = totalSeconds;
        updateDisplay();
    }

    function startTimer() {
        if (isRunning) return;
        isRunning = true;
        startBtn.disabled = true;
        pauseBtn.disabled = false;

        timerInterval = setInterval(function () {
            remainingSeconds--;
            updateDisplay();

            if (remainingSeconds <= 0) {
                clearInterval(timerInterval);
                timerInterval = null;
                isRunning = false;
                playCompletionSound();
                onTimerComplete();
            }
        }, 1000);
    }

    function pauseTimer() {
        if (!isRunning) return;
        clearInterval(timerInterval);
        timerInterval = null;
        isRunning = false;
        startBtn.disabled = false;
        pauseBtn.disabled = true;
    }

    function stopTimer() {
        clearInterval(timerInterval);
        timerInterval = null;
        isRunning = false;
        startBtn.disabled = false;
        pauseBtn.disabled = true;
    }

    function resetTimer() {
        stopTimer();
        totalSeconds = getDurationForMode(currentMode);
        remainingSeconds = totalSeconds;
        updateDisplay();
    }

    function onTimerComplete() {
        if (currentMode === 'work') {
            sessionsCompleted++;
            sessionCountEl.textContent = sessionsCompleted;
            saveSession();

            // Auto switch to break
            if (sessionsCompleted % 4 === 0) {
                setMode('longBreak');
            } else {
                setMode('shortBreak');
            }
        } else {
            // Break finished, go back to work
            setMode('work');
        }

        startBtn.disabled = false;
        pauseBtn.disabled = true;
    }

    // --- History / localStorage ---
    function loadHistory() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
        } catch (e) {
            return [];
        }
    }

    function saveHistory(history) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
        } catch (e) {
            // Storage full or unavailable
        }
    }

    function saveSession() {
        var history = loadHistory();
        var task = taskInput.value.trim() || 'Untitled';
        var duration = parseInt(workDurationInput.value, 10) || 25;
        var entry = {
            task: task,
            duration: duration,
            completedAt: new Date().toISOString()
        };
        history.unshift(entry);
        // Keep last 100 entries
        if (history.length > 100) {
            history = history.slice(0, 100);
        }
        saveHistory(history);
        renderHistory();
    }

    function renderHistory() {
        var history = loadHistory();
        totalSessionsEl.textContent = history.length;

        if (history.length === 0) {
            historyList.innerHTML = '<li class="history-empty">No sessions yet. Start your first Pomodoro!</li>';
            return;
        }

        historyList.innerHTML = '';
        history.forEach(function (entry) {
            var li = document.createElement('li');
            li.className = 'history-item';

            var date = new Date(entry.completedAt);
            var timeStr = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
                ' ' + date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

            li.innerHTML =
                '<span class="history-item__task">' + escapeHtml(entry.task) + '</span>' +
                '<span class="history-item__meta">' + entry.duration + 'min &middot; ' + timeStr + '</span>';
            historyList.appendChild(li);
        });
    }

    function clearHistory() {
        if (confirm('Clear all session history?')) {
            saveHistory([]);
            renderHistory();
        }
    }

    function escapeHtml(str) {
        var div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // --- Event Listeners ---
    startBtn.addEventListener('click', startTimer);
    pauseBtn.addEventListener('click', pauseTimer);
    resetBtn.addEventListener('click', resetTimer);
    clearHistoryBtn.addEventListener('click', clearHistory);

    modeTabs.forEach(function (tab) {
        tab.addEventListener('click', function () {
            setMode(tab.dataset.mode);
        });
    });

    // Update timer when settings change (only if not running)
    [workDurationInput, shortBreakDurationInput, longBreakDurationInput].forEach(function (input) {
        input.addEventListener('change', function () {
            if (!isRunning) {
                totalSeconds = getDurationForMode(currentMode);
                remainingSeconds = totalSeconds;
                updateDisplay();
            }
        });
    });

    // --- Init ---
    progressCircle.style.strokeDasharray = CIRCUMFERENCE;
    appEl.setAttribute('data-mode', 'work');
    updateDisplay();
    renderHistory();
})();
