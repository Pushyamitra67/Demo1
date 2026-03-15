import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInAnonymously, signInWithCustomToken } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, setLogLevel } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// --- Global Constants and Firebase Setup ---
const API_KEY = ""; // Kept empty for Canvas environment
const API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=" + API_KEY;

// DOM Elements (accessible globally after initialization)
const chatWindow = document.getElementById('chat-window');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const voiceMic = document.getElementById('voice-mic');
const llmModal = document.getElementById('llm-modal');
const transformerOutput = document.getElementById('transformer-output');
const pairingsOutput = document.getElementById('pairings-output');

// Dummy Recipe Data (simulated database content)
const currentRecipe = {
    name: "Classic Sourdough Loaf",
    ingredients: [
        "50g active sourdough starter",
        "350g water (warm, around 90°F)",
        "500g bread flour",
        "10g fine sea salt"
    ],
    steps: [
        "In a large bowl, combine the starter and water. Add the flour and mix until no dry spots remain. Let rest for 30 minutes (autolyse).",
        "Add the salt and mix thoroughly for 2-3 minutes until the dough tightens.",
        "Over the next 3-4 hours, perform a series of 4 sets of 'stretch and folds' every 30 minutes.",
        "Gently pre-shape the dough into a loose round and rest for 20 minutes. Then, perform the final shaping into a tight boule or batard.",
        "Place the dough in a banneton basket and proof in the refrigerator for 12-16 hours.",
        "Preheat your oven with a Dutch oven inside to 500°F (260°C). Drop the dough into the Dutch oven, score it, cover, and bake for 20 minutes.",
        "Remove the lid, reduce the temperature to 450°F (230°C), and bake uncovered for another 20-25 minutes until the crust is deep golden brown.",
        "Cool completely on a wire rack for at least 2 hours before slicing."
    ]
};
let currentStepIndex = 0;

async function initFirebase() {
    try {
        setLogLevel('debug');
        const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
        const firebaseConfig = JSON.parse(typeof __firebase_config !== 'undefined' ? __firebase_config : '{}');
        
        if (Object.keys(firebaseConfig).length === 0) {
            console.error("Firebase config is missing. Cannot initialize Firestore.");
            return;
        }

        window.firebaseApp = initializeApp(firebaseConfig);
        window.db = getFirestore(window.firebaseApp);
        window.auth = getAuth(window.firebaseApp);
        
        const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;
        
        if (initialAuthToken) {
            await signInWithCustomToken(window.auth, initialAuthToken);
        } else {
            await signInAnonymously(window.auth);
        }
        
        window.userId = window.auth.currentUser?.uid || crypto.randomUUID();
        console.log("Firebase initialized. User ID:", window.userId);

        // Update UI after auth is ready
        window.auth.onAuthStateChanged(user => {
            if (user) {
                document.getElementById('user-display').textContent = `User ID: ${user.uid}`;
            } else {
                document.getElementById('user-display').textContent = 'User: Anonymous';
            }
        });
        
    } catch (error) {
        console.error("Firebase initialization failed:", error);
    }
}
initFirebase();

// --- UI Helper Functions (Made global for HTML access) ---

window.onload = function() {
    // Initial display of user ID if auth finished before onload
     document.getElementById('user-display').textContent = `User ID: ${typeof window.userId !== 'undefined' ? window.userId : 'Initializing...'}`;
};

window.toggleChat = function() {
    chatWindow.classList.toggle('open');
    if (chatWindow.classList.contains('open')) {
        chatInput.focus();
    }
}

window.showModal = function(title, contentHTML) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = contentHTML;
    llmModal.classList.add('open');
}

window.closeModal = function() {
    llmModal.classList.remove('open');
}

// --- Chatbot & Voice Functions ---

function appendMessage(text, sender) {
    const messageElement = document.createElement('div');
    messageElement.classList.add('chat-message', 'text-sm');
    messageElement.textContent = text;
    if (sender === 'user') {
        messageElement.classList.add('user-message');
    } else {
        messageElement.classList.add('bot-message');
    }
    chatMessages.appendChild(messageElement);
    chatMessages.scrollTop = chatMessages.scrollHeight; // Auto-scroll
}

function speakResponse(text) {
    if ('speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.voice = window.speechSynthesis.getVoices().find(v => v.lang.startsWith('en'));
        utterance.pitch = 1;
        utterance.rate = 1.1;
        window.speechSynthesis.speak(utterance);
    }
}

window.sendChatMessage = function() {
    const text = chatInput.value.trim();
    if (text === '') return;
    
    appendMessage(text, 'user');
    chatInput.value = '';

    processChatQuery(text);
}

function processChatQuery(query) {
    const lowerQuery = query.toLowerCase();
    let response = null;

    // Simple local logic for navigation
    if (lowerQuery.includes("next step") || lowerQuery.includes("what's next")) {
        currentStepIndex = Math.min(currentStepIndex + 1, currentRecipe.steps.length - 1);
        response = `The next step (${currentStepIndex + 1} of ${currentRecipe.steps.length}) is: ${currentRecipe.steps[currentStepIndex]}`;
    } else if (lowerQuery.includes("previous step") || lowerQuery.includes("go back")) {
        currentStepIndex = Math.max(currentStepIndex - 1, 0);
        response = `Going back. Step ${currentStepIndex + 1} is: ${currentRecipe.steps[currentStepIndex]}`;
    } else if (lowerQuery.includes("ingredients") || lowerQuery.includes("how much")) {
        response = `The full ingredient list is: ${currentRecipe.ingredients.join('; ')}. What ingredient are you specifically asking about?`;
    } else {
        // For complex queries, use the Gemini API
        callGeminiChat(query);
        return;
    }

    // Handle local response
    appendMessage(response, 'bot');
    speakResponse(response);
}

// --- Voice Recognition Setup ---

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.lang = 'en-US';

    recognition.onstart = () => { voiceMic.classList.add('active'); };
    recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        appendMessage(transcript, 'user');
        processChatQuery(transcript);
    };
    recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        appendMessage("Sorry, I didn't catch that. Please try typing or speaking again.", 'bot');
        speakResponse("Sorry, I didn't catch that. Please try again.");
        voiceMic.classList.remove('active');
    };
    recognition.onend = () => { voiceMic.classList.remove('active'); };
} else {
    voiceMic.disabled = true;
    voiceMic.title = "Voice recognition not supported by your browser.";
    voiceMic.style.opacity = 0.5;
}

window.startVoiceRecognition = function() {
    if (recognition) {
        try {
            recognition.start();
        } catch (e) {
            console.error("Recognition already started or error:", e);
        }
    } else {
        appendMessage("Voice input is not supported in this browser.", 'bot');
    }
}

// --- Gemini API Call Functions ---

async function simulateGeminiApiCall(prompt, systemInstruction) {
    const payload = {
        contents: [{ parts: [{ text: prompt }] }],
        systemInstruction: { parts: [{ text: systemInstruction }] },
        tools: [{ "google_search": {} }], 
    };

    const maxRetries = 3;
    for (let i = 0; i < maxRetries; i++) {
        try {
            const response = await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                if (response.status === 429 && i < maxRetries - 1) {
                    const delay = Math.pow(2, i) * 1000 + Math.random() * 1000;
                    await new Promise(resolve => setTimeout(resolve, delay));
                    continue;
                }
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const result = await response.json();
            const candidate = result.candidates?.[0];
            
            if (candidate && candidate.content?.parts?.[0]?.text) {
                const text = candidate.content.parts[0].text;
                let sources = [];
                // Extraction of grounding metadata omitted for brevity, but the structure is returned
                return { text, sources };
            } else {
                throw new Error("Invalid response structure or content missing from API.");
            }

        } catch (error) {
            console.error(`Attempt ${i + 1} failed:`, error);
            if (i === maxRetries - 1) throw error;
        }
    }
}

async function callGeminiChat(prompt) {
    const systemPrompt = `You are Prerna's Baking Assistant. Your goal is to provide concise, encouraging, and helpful guidance for the user's baking project, the ${currentRecipe.name}. Refer to the recipe steps and ingredients provided below. Keep your responses short and friendly.

    Recipe Steps:
    ${currentRecipe.steps.map((step, i) => `${i + 1}. ${step}`).join('\n')}
    
    Recipe Ingredients:
    ${currentRecipe.ingredients.join(', ')}
    
    User's Current Focus Step: Step ${currentStepIndex + 1}: ${currentRecipe.steps[currentStepIndex]}
    `;

    const query = `The user is currently on Step ${currentStepIndex + 1} of the ${currentRecipe.name} recipe. Answer their query: "${prompt}"`;
    
    appendMessage("Thinking...", 'bot');
    
    try {
        const response = await simulateGeminiApiCall(query, systemPrompt);
        chatMessages.lastChild.textContent = response.text;
        speakResponse(response.text);

    } catch (error) {
        chatMessages.lastChild.textContent = "Oops! My brain is covered in flour right now. Could you rephrase your question?";
        speakResponse("Oops! My brain is covered in flour right now.");
    }
    chatMessages.scrollTop = chatMessages.scrollHeight;
}


// --- Feature 1: Recipe Transformer ---
window.transformRecipe = async function() {
    transformerOutput.classList.remove('hidden');
    const contentDiv = document.getElementById('transformer-content');
    
    contentDiv.innerHTML = '<div class="text-center p-4"><i class="fas fa-spinner fa-spin text-berry"></i> Brainstorming creative variations...</div>';
    
    const prompt = `Analyze the following recipe for "${currentRecipe.name}" and provide two distinct, practical variations. For each variation, list the new key ingredients and explain the flavor change in one short sentence.

    Recipe:
    Ingredients: ${currentRecipe.ingredients.join(', ')}
    Steps Summary: ${currentRecipe.steps.slice(0, 3).join('. ')}
    `;
    
    const systemPrompt = "You are a creative culinary expert and baking innovator. Format your response clearly using Markdown headings for each variation.";

    try {
        const response = await simulateGeminiApiCall(prompt, systemPrompt);
        
        showModal("Creative Recipe Transformer", response.text);
        contentDiv.innerHTML = response.text.replace(/## /g, '<p class="font-bold mt-2 text-chocolate/90">').replace(/\n/g, '<br>');

    } catch (error) {
        contentDiv.innerHTML = '<p class="text-red-500">Error generating variations. Please try again!</p>';
    }
}

// --- Feature 2: Suggest Pairings ---
window.suggestPairings = async function() {
    pairingsOutput.classList.remove('hidden');
    const contentDiv = document.getElementById('pairings-content');
    
    contentDiv.innerHTML = '<div class="text-center p-4"><i class="fas fa-spinner fa-spin text-berry"></i> Analyzing flavor profile and suggesting pairings...</div>';
    
    const prompt = `Based on the flavor profile of a 'Classic Sourdough Loaf' (tangy, crusty, complex), suggest two ideal food or drink pairings. For each pairing, provide the name and a concise, one-sentence explanation of why it complements the sourdough (e.g., contrast, shared notes, or balance).`;
    
    const systemPrompt = "You are a gourmet culinary sommelier and food pairing expert. Format your response clearly using Markdown headings for each pairing.";

    try {
        const response = await simulateGeminiApiCall(prompt, systemPrompt);
        
        showModal("Suggested Pairings", response.text);
        contentDiv.innerHTML = response.text.replace(/## /g, '<p class="font-bold mt-2 text-chocolate/90">').replace(/\n/g, '<br>');

    } catch (error) {
        contentDiv.innerHTML = '<p class="text-red-500">Error suggesting pairings. Please try again!</p>';
    }
}