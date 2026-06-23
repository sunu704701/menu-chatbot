document.addEventListener('DOMContentLoaded', () => {
    const chatMessages = document.getElementById('chat-messages');
    const chatInput = document.getElementById('chat-input');
    const chatForm = document.getElementById('chat-form');
    const sendBtn = document.getElementById('send-btn');
    const clearBtn = document.getElementById('clear-btn');
    const typingContainer = document.getElementById('typing-container');
    const suggestionButtons = document.querySelectorAll('.tag-btn, .quick-tag-chip');

    // In-memory conversation history
    let chatHistory = [];

    // Enable/disable send button based on input content
    chatInput.addEventListener('input', () => {
        sendBtn.disabled = chatInput.value.trim() === '';
    });

    // Form submit handler
    chatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const message = chatInput.value.trim();
        if (message) {
            handleSendMessage(message);
        }
    });

    // Suggestion chip click handlers
    suggestionButtons.forEach(button => {
        button.addEventListener('click', () => {
            const message = button.getAttribute('data-msg');
            if (message) {
                handleSendMessage(message);
            }
        });
    });

    // Clear conversation handler
    clearBtn.addEventListener('click', () => {
        // Reset message log to only show the initial greeting
        chatMessages.innerHTML = `
            <div class="message bot">
                <div class="msg-avatar">🍲</div>
                <div class="msg-bubble">안녕하세요! 오늘의 메뉴 선택을 도와드릴 AI 맛집 비서 <strong>맛비게이션</strong>입니다. 🍲✨<br><br>"오늘 점심 뭐 먹지?", "비 오는 날 어울리는 국물 요리가 있을까?" 처럼 편하게 말씀해 주세요! <br><br>또는 왼쪽의 추천 키워드나 아래의 간편 칩을 누르시면 바로 추천이 시작됩니다. 😊</div>
            </div>
        `;
        chatHistory = [];
        chatInput.value = '';
        sendBtn.disabled = true;
        scrollToBottom();
    });

    // Send Message flow
    async function handleSendMessage(messageText) {
        // 1. Show user message
        appendMessage('user', messageText);
        chatInput.value = '';
        sendBtn.disabled = true;
        scrollToBottom();

        // 2. Show typing indicator
        showTyping(true);
        scrollToBottom();

        try {
            // 3. Request LLM suggestion from backend proxy
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    message: messageText,
                    history: chatHistory
                })
            });

            let data;
            try {
                data = await response.json();
            } catch (e) {
                throw new Error(`응답 파싱 실패 (상태 코드: ${response.status})`);
            }

            if (!response.ok) {
                throw new Error(data.error || `서버 오류 (상태 코드: ${response.status})`);
            }

            // 4. Hide typing indicator & show AI response
            showTyping(false);
            appendMessage('bot', data.response);

            // 5. Append to conversation history
            chatHistory.push({ role: 'user', content: messageText });
            chatHistory.push({ role: 'assistant', content: data.response });

        } catch (error) {
            console.error('오류 발생:', error);
            showTyping(false);
            appendMessage('bot', `⚠️ 추천 데이터를 가져오는 중에 오류가 발생했습니다.<br><small>${error.message}</small><br>잠시 후 다시 시도해 주세요.`);
        }

        scrollToBottom();
    }

    // Helper to append message bubble to UI
    function appendMessage(sender, text) {
        const messageDiv = document.createElement('div');
        messageDiv.classList.add('message', sender);

        const avatarDiv = document.createElement('div');
        avatarDiv.classList.add('msg-avatar');
        avatarDiv.innerText = sender === 'user' ? '👤' : '🍲';

        const bubbleDiv = document.createElement('div');
        bubbleDiv.classList.add('msg-bubble');
        
        if (sender === 'user') {
            bubbleDiv.innerText = text;
        } else {
            // Render basic markdown formatting for the Bot response
            bubbleDiv.innerHTML = formatMarkdown(text);
        }

        messageDiv.appendChild(avatarDiv);
        messageDiv.appendChild(bubbleDiv);
        chatMessages.appendChild(messageDiv);
    }

    // Show or hide typing indicator
    function showTyping(show) {
        if (show) {
            typingContainer.style.display = 'block';
        } else {
            typingContainer.style.display = 'none';
        }
    }

    // Smooth scroll chat log to the bottom
    function scrollToBottom() {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    // Clean up and format markdown text (bolds and bullet points) to HTML
    function formatMarkdown(text) {
        // Escaping tags to prevent XSS
        let html = text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");

        // Bold (**bold text**)
        html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        html = html.replace(/\*(.*?)\*/g, '<strong>$1</strong>');

        // Line-by-line parsing for lists and breaks
        const lines = html.split('\n');
        let inList = false;
        const formattedLines = [];

        lines.forEach(line => {
            const trimmed = line.trim();
            if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
                const itemContent = trimmed.substring(2);
                if (!inList) {
                    formattedLines.push('<ul>');
                    inList = true;
                }
                formattedLines.push(`<li>${itemContent}</li>`);
            } else {
                if (inList) {
                    formattedLines.push('</ul>');
                    inList = false;
                }
                formattedLines.push(line);
            }
        });

        if (inList) {
            formattedLines.push('</ul>');
        }

        let result = formattedLines.join('\n');
        result = result.replace(/\n/g, '<br>');
        
        // Remove trailing linebreaks around list structures to maintain styling spacing
        result = result.replace(/<\/ul><br>/g, '</ul>');
        result = result.replace(/<ul><br>/g, '<ul>');
        result = result.replace(/<\/li><br>/g, '</li>');

        return result;
    }
});
