/* ===================================================================
   KARIGARAI PROTOTYPE — 100% PURE HTML/CSS/JAVASCRIPT IMPLEMENTATION
   Role-Based Views (Buyer: Products Only | Seller: AI Tools & Studio)
   Live Cloud Sync via Firebase Firestore ('products' collection)
=================================================================== */

// Firebase Config (From Firebase Project: karigarai-1c185)
const firebaseConfig = {
    apiKey: "AIzaSyAK0d0A4F4d25XZto9T0TLMFxzPWd8_v_Y",
    authDomain: "karigarai-1c185.firebaseapp.com",
    projectId: "karigarai-1c185",
    storageBucket: "karigarai-1c185.firebasestorage.app",
    messagingSenderId: "98581147725",
    appId: "1:98581147725:web:526762ce96317cb4b6ec04",
    measurementId: "G-9GRP6PV9G0"
};

if (typeof firebase !== "undefined" && !firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

// Google Apps Script Web App URL for 6-Digit Email OTP
const GOOGLE_OTP_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxPTmVFLmHt3gDOkSfT37CN3H9pXsrHmRObuBy-NcdSehFOVL__rR7g4NIib8__UBnA/exec";

// Commission & Admin UPI Scanner Config (First 9 orders free; Order 10+ is uncapped 2% of product price)
const KARIGAR_UPI_ID = "santhosh220508@fam";
const KARIGAR_UPI_NAME = "KarigarAI";
const KARIGAR_FREE_ORDERS = 9;
const KARIGAR_COMMISSION_RATE = 0.02;
const KARIGAR_WALLET_KEY = "karigar_wallet_lock_v6";
const KARIGAR_WIN_PREFIX = "KARIGAR_LOCK_STATE_V6:";
const SELLER_PAYOUT_QR_KEY = "karigar_seller_payout_upi_v1";
const VERIFIED_EMAILS_KEY = "karigar_verified_emails_v1";
const CUSTOM_PRODUCTS_KEY = "karigar_custom_products";
const FIRESTORE_PRODUCTS_COLLECTION = "products";

let generatedEmailOtp = null;
let otpExpiryTime = 0;
let isEmailOtpVerified = false;
let lastOtpEmail = "";
let isSellerAadhaarValid = false;

let activeBuyerPaymentMode = "gpay"; // "gpay" or "cod"
let activeCodDeliveryOtp = null;
let isCodQrUnlockedByOtp = false;
let unsubscribeFirestoreProducts = null;

let verifiedEmailsList = [];
try {
    const savedEmails = localStorage.getItem(VERIFIED_EMAILS_KEY);
    if (savedEmails) verifiedEmailsList = JSON.parse(savedEmails);
} catch (e) {}

function isEmailAlreadyVerified(email) {
    if (!email) return false;
    const clean = email.trim().toLowerCase();
    if (verifiedEmailsList.includes(clean)) return true;

    try {
        const legacy = JSON.parse(localStorage.getItem("karigar_verified_emails") || "[]");
        if (Array.isArray(legacy) && legacy.map(e => String(e).toLowerCase()).includes(clean)) {
            markEmailAsVerified(clean);
            return true;
        }
    } catch (e) {}

    return false;
}

function markEmailAsVerified(email) {
    if (!email) return;
    const clean = email.trim().toLowerCase();
    if (!verifiedEmailsList.includes(clean)) {
        verifiedEmailsList.push(clean);
        try {
            localStorage.setItem(VERIFIED_EMAILS_KEY, JSON.stringify(verifiedEmailsList));
        } catch (e) {}
    }
}

function loadKarigarWalletState() {
    const fallback = {
        lockedRole: null,
        completedSellerOrders: 0,
        walletBalance: 0,
        usedUtrs: [],
        pendingOrderPrice: 1250
    };

    try {
        const saved = localStorage.getItem(KARIGAR_WALLET_KEY);
        if (saved) return { ...fallback, ...JSON.parse(saved) };
    } catch (e) {}

    try {
        if (typeof window.name === "string" && window.name.startsWith(KARIGAR_WIN_PREFIX)) {
            return { ...fallback, ...JSON.parse(window.name.slice(KARIGAR_WIN_PREFIX.length)) };
        }
    } catch (e) {}

    return fallback;
}

let karigarWallet = loadKarigarWalletState();
let karigarSelectedTopup = 200;
let karigarNeededTopup = 200;

let sellerPayoutUpi = "";
try {
    sellerPayoutUpi = localStorage.getItem(SELLER_PAYOUT_QR_KEY) || "";
} catch (e) {}

function saveKarigarWalletState() {
    const raw = JSON.stringify(karigarWallet);
    try { localStorage.setItem(KARIGAR_WALLET_KEY, raw); } catch (e) {}
    try { window.name = KARIGAR_WIN_PREFIX + raw; } catch (e) {}
    renderKarigarTopRightBox();
}

let currentUser = null;

let customSellerProducts = [];
let bulkOrdersList = [];
let sellerBulkSettings = { moq: 20, leadDays: 7 };
let sellerNotifications = [];
let activeNotificationFilter = "all";
let activeCategoryFilter = "all";
let originalPreviewSrc = null;
let currentProcessedImage = null;
let voiceTranslationData = { original: "", english: "", hindi: "" };
let domTextNodes = [];
let originalDomTexts = new Map();


/* ================= FIRESTORE + LOCALSTORAGE PRODUCT SYNC ================= */

function getFirestoreDb() {
    if (
        typeof firebase !== "undefined" &&
        firebase.apps &&
        firebase.apps.length &&
        typeof firebase.firestore === "function"
    ) {
        return firebase.firestore();
    }
    return null;
}

function sanitizeImageForFirestore(imgData) {
    if (!imgData || typeof imgData !== "string") return null;
    if (imgData.length > 750000) {
        return compressDataUrlForCloud(imgData);
    }
    return imgData;
}

function compressDataUrlForCloud(dataUrl) {
    try {
        const img = new Image();
        img.src = dataUrl;
        if (!img.complete || !img.naturalWidth) return null;
        const canvas = document.createElement("canvas");
        const maxDim = 600;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL("image/jpeg", 0.72);
        return compressed.length <= 750000 ? compressed : null;
    } catch (e) {
        return null;
    }
}

function readProductsFromStorage() {
    try {
        const savedProds = localStorage.getItem(CUSTOM_PRODUCTS_KEY);
        if (savedProds) {
            const parsed = JSON.parse(savedProds);
            if (Array.isArray(parsed)) {
                customSellerProducts = parsed;
            }
        }
    } catch (e) {
        console.warn("Read products storage error:", e);
    }
    return customSellerProducts;
}

function saveProductsToStorage() {
    try {
        localStorage.setItem(CUSTOM_PRODUCTS_KEY, JSON.stringify(customSellerProducts));
    } catch (e) {
        const lightweightProducts = customSellerProducts.map(item => ({
            ...item,
            image: null
        }));
        try {
            localStorage.setItem(CUSTOM_PRODUCTS_KEY, JSON.stringify(lightweightProducts));
        } catch (innerErr) {
            console.warn("Storage full:", innerErr);
        }
    }
}

function startRealtimeFirestoreProductsSync() {
    const db = getFirestoreDb();
    if (!db) {
        console.warn("Firestore SDK not loaded—using localStorage fallback.");
        readProductsFromStorage();
        renderCustomProductsToBuyerGrid();
        ensureSellerPublishedProductsBox();
        return;
    }

    if (typeof unsubscribeFirestoreProducts === "function") {
        return;
    }

    unsubscribeFirestoreProducts = db
        .collection(FIRESTORE_PRODUCTS_COLLECTION)
        .onSnapshot(
            (snapshot) => {
                const cloudItems = [];
                snapshot.forEach((doc) => {
                    const data = doc.data() || {};
                    cloudItems.push({
                        id: doc.id,
                        name: data.name || "Handcrafted Artisan Craft",
                        subtitle: data.subtitle || "Handcrafted · Verified Artisan",
                        price: Number(data.price) || 1250,
                        category: data.category || detectCraftCategory(data.name || ""),
                        stock: Math.max(0, Number(data.stock ?? 1)),
                        image: data.image || null,
                        createdAt: Number(data.createdAt) || 0
                    });
                });

                cloudItems.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                customSellerProducts = cloudItems;
                saveProductsToStorage();

                renderCustomProductsToBuyerGrid();
                ensureSellerPublishedProductsBox();
            },
            (error) => {
                console.error("Firestore realtime sync error:", error);
                readProductsFromStorage();
                renderCustomProductsToBuyerGrid();
                ensureSellerPublishedProductsBox();
            }
        );
}

// Built-in Comprehensive UI Translation Dictionaries (Instant & Offline-Safe)
const UI_DICTIONARY = {
    hi: {
        "KarigarAI": "कारीगरAI",
        "Smart Business for Artisans": "कारीगरों के लिए स्मार्ट व्यवसाय",
        "Artisan": "कारीगर",
        "Seller": "विक्रेता",
        "Buyer": "खरीदार",
        "Retailer": "खुदरा विक्रेता",
        "AI-POWERED BUSINESS MANAGER": "AI-संचालित व्यवसाय प्रबंधक",
        "HANDMADE MARKETPLACE": "हस्तशिल्प मार्केटप्लेस",
        "Turn your craft into a digital business.": "अपने शिल्प को एक डिजिटल व्यवसाय में बदलें।",
        "Turn your craft": "अपने शिल्प को",
        "into a digital business.": "डिजिटल व्यवसाय में बदलें।",
        "Create professional product listings, discover competitive prices and reach buyers across India — with the power of AI.": "पेशेवर उत्पाद लिस्टिंग बनाएं, प्रतिस्पर्धी मूल्य खोजें और भारत भर के खरीदारों तक पहुंचें — AI की शक्ति के साथ।",
        "Discover authentic handmade crafts from skilled artisans across India with transparent pricing and direct ordering.": "पारदर्शी मूल्य निर्धारण और प्रत्यक्ष ऑर्डर के साथ पूरे भारत के कुशल कारीगरों से प्रामाणिक हस्तनिर्मित शिल्प खोजें।",
        "Add New Product": "नया उत्पाद जोड़ें",
        "Explore Available Products": "उपलब्ध उत्पाद देखें",
        "AI Catalog": "AI कैटलॉग",
        "Generated": "जनरेट हुआ",
        "Smart Price": "स्मार्ट मूल्य",
        "Products Listed": "सूचीबद्ध उत्पाद",
        "Potential Sales": "संभावित बिक्री",
        "Buyer Views": "खरीदार दृश्य",
        "Product Rating": "उत्पाद रेटिंग",
        "YOUR AI ASSISTANT": "आपका AI सहायक",
        "What would you like to do?": "आप क्या करना चाहेंगे?",
        "AI Image Studio": "AI इमेज स्टूडियो",
        "Turn ordinary product photos into professional e-commerce images.": "साधारण उत्पाद तस्वीरों को पेशेवर ई-कॉमर्स छवियों में बदलें।",
        "Background Removal · Lighting · Crop": "पृष्ठभूमि हटाना · प्रकाश · क्रॉप",
        "Smart Catalog": "स्मार्ट कैटलॉग",
        "Describe your product in your regional language and let AI do the rest.": "अपने उत्पाद का वर्णन अपनी क्षेत्रीय भाषा में करें और बाकी AI पर छोड़ दें।",
        "Voice · Translation · SEO": "आवाज़ · अनुवाद · SEO",
        "Dynamic Pricing": "गतिशील मूल्य निर्धारण",
        "Get an AI-powered competitive price based on costs and market trends.": "लागत और बाजार के रुझान के आधार पर AI-संचालित प्रतिस्पर्धी मूल्य प्राप्त करें।",
        "Market · Cost · Demand": "बाजार · लागत · मांग",
        "Bulk Orders": "थोक ऑर्डर",
        "Market Link": "मार्केट लिंक",
        "Connect your products with buyers, retailers and larger markets.": "अपने उत्पादों को खरीदारों, खुदरा विक्रेताओं और बड़े बाजारों से जोड़ें।",
        "B2B · Buyers · Government": "B2B · खरीदार · सरकार",
        "YOUR INVENTORY": "आपकी सूची",
        "My Products": "मेरे उत्पाद",
        "AUTHENTIC CATALOG": "प्रामाणिक कैटलॉग",
        "Available Handmade Crafts": "उपलब्ध हस्तनिर्मित शिल्प",
        "View All →": "सभी देखें →",
        "Order Now 🛍": "अभी ऑर्डर करें 🛍",
        "All Crafts": "सभी शिल्प",
        "STEP 01": "चरण 01",
        "STEP 02": "चरण 02",
        "STEP 03": "चरण 03",
        "STEP 04": "चरण 04"
    },
    ta: {
        "KarigarAI": "காரிகர்AI",
        "Smart Business for Artisans": "கைவினைஞர்களுக்கான ஸ்மார்ட் வணிகம்",
        "Artisan": "கைவினைஞர்",
        "Seller": "விற்பனையாளர்",
        "Buyer": "வாங்குபவர்",
        "Retailer": "சில்லறை விற்பனையாளர்",
        "AI-POWERED BUSINESS MANAGER": "AI-இயங்கும் வணிக மேலாளர்",
        "HANDMADE MARKETPLACE": "கைவினை சந்தை",
        "Turn your craft into a digital business.": "உங்கள் கைவினையை டிஜிட்டல் வணிகமாக மாற்றுங்கள்.",
        "Turn your craft": "உங்கள் கைவினையை",
        "into a digital business.": "டிஜிட்டல் வணிகமாக மாற்றுங்கள்.",
        "Create professional product listings, discover competitive prices and reach buyers across India — with the power of AI.": "தொழில்முறை தயாரிப்பு பட்டியல்களை உருவாக்குங்கள், சிறந்த விலைகளைக் கண்டறியுங்கள் மற்றும் இந்தியா முழுவதும் உள்ள வாங்குபவர்களை சென்றடையுங்கள் — AI ஆற்றலுடன்.",
        "Discover authentic handmade crafts from skilled artisans across India with transparent pricing and direct ordering.": "வெளிப்படையான விலை மற்றும் நேரடி ஆர்டருடன் இந்தியா முழுவதிலும் உள்ள திறமையான கைவினைஞர்களிடமிருந்து உண்மையான கைவினைப் பொருட்களைக் கண்டறியவும்.",
        "Add New Product": "புதிய தயாரிப்பைச் சேர்",
        "Explore Available Products": "கிடைக்கும் தயாரிப்புகளை ஆராயுங்கள்",
        "AI Catalog": "AI பட்டியல்",
        "Generated": "உருவாக்கப்பட்டது",
        "Smart Price": "ஸ்மார்ட் விலை",
        "Products Listed": "பட்டியலிடப்பட்ட தயாரிப்புகள்",
        "Potential Sales": "சாத்தியமான விற்பனை",
        "Buyer Views": "வாங்குபவர் பார்வைகள்",
        "Product Rating": "தயாரிப்பு மதிப்பீடு",
        "YOUR AI ASSISTANT": "உங்கள் AI உதவியாளர்",
        "What would you like to do?": "நீங்கள் என்ன செய்ய விரும்புகிறீர்கள்?",
        "AI Image Studio": "AI பட அரங்கம் (ஸ்டுடியோ)",
        "Turn ordinary product photos into professional e-commerce images.": "சாதாரண தயாரிப்பு புகைப்படங்களை தொழில்முறை இ-காமர்ஸ் படங்களாக மாற்றுங்கள்.",
        "Background Removal · Lighting · Crop": "பின்னணி நீக்கம் · வெளிச்சம் · வெட்டுதல்",
        "Smart Catalog": "ஸ்மார்ட் பட்டியல்",
        "Describe your product in your regional language and let AI do the rest.": "உங்கள் தயாரிப்பை உங்கள் தாய்மொழியில் விவரியுங்கள், மீதியை AI செய்யும்.",
        "Voice · Translation · SEO": "குரல் · மொழிபெயர்ப்பு · SEO",
        "Dynamic Pricing": "டைனமிக் விலை நிர்ணயம்",
        "Get an AI-powered competitive price based on costs and market trends.": "செலவுகள் மற்றும் சந்தை போக்குகளின் அடிப்படையில் AI-இயங்கும் போட்டி விலையைப் பெறுங்கள்.",
        "Market · Cost · Demand": "சந்தை · செலவு · தேவை",
        "Bulk Orders": "மொத்த ஆர்டர்கள்",
        "Market Link": "சந்தை இணைப்பு",
        "Connect your products with buyers, retailers and larger markets.": "உங்கள் தயாரிப்புகளை வாங்குபவர்கள், சில்லறை விற்பனையாளர்கள் மற்றும் பெரிய சந்தைகளுடன் இணைக்கவும்.",
        "B2B · Buyers · Government": "B2B · வாங்குபவர்கள் · அரசு",
        "YOUR INVENTORY": "உங்கள் இருப்பு",
        "My Products": "என் தயாரிப்புகள்",
        "AUTHENTIC CATALOG": "உண்மையான பட்டியல்",
        "Available Handmade Crafts": "கிடைக்கும் கைவினை பொருட்கள்",
        "View All →": "அனைத்தையும் காண்க →",
        "Order Now 🛍": "இப்போது ஆர்டர் செய்க 🛍",
        "All Crafts": "அனைத்து கைவினைகளும்",
        "STEP 01": "படி 01",
        "STEP 02": "படி 02",
        "STEP 03": "படி 03",
        "STEP 04": "படி 04"
    }
};

// Cache manager
const i18nCache = {
    hi: Object.assign({}, UI_DICTIONARY.hi),
    ta: Object.assign({}, UI_DICTIONARY.ta)
};

try {
    const savedHi = localStorage.getItem("karigar_i18n_hi");
    if (savedHi) Object.assign(i18nCache.hi, JSON.parse(savedHi));
    const savedTa = localStorage.getItem("karigar_i18n_ta");
    if (savedTa) Object.assign(i18nCache.ta, JSON.parse(savedTa));
    readProductsFromStorage();
    const savedBulkOrders = localStorage.getItem("karigar_bulk_orders");
    if (savedBulkOrders) bulkOrdersList = JSON.parse(savedBulkOrders);
    const savedBulkSettings = localStorage.getItem("karigar_bulk_settings");
    if (savedBulkSettings) sellerBulkSettings = Object.assign(sellerBulkSettings, JSON.parse(savedBulkSettings));
    const savedNotifs = localStorage.getItem("karigar_seller_notifications");
    if (savedNotifs) sellerNotifications = JSON.parse(savedNotifs);
} catch (e) {
    console.warn("localStorage init error:", e);
}

function persistAllAppState() {
    try {
        if (currentUser) {
            localStorage.setItem("karigar_user", JSON.stringify(currentUser));
        }
        saveProductsToStorage();
        localStorage.setItem("karigar_bulk_orders", JSON.stringify(bulkOrdersList));
        localStorage.setItem("karigar_bulk_settings", JSON.stringify(sellerBulkSettings));
        localStorage.setItem("karigar_seller_notifications", JSON.stringify(sellerNotifications));
        if (sellerPayoutUpi) {
            localStorage.setItem(SELLER_PAYOUT_QR_KEY, sellerPayoutUpi);
        }
    } catch (e) {}
    saveKarigarWalletState();
}


/* ================= SELLER PAYOUT QR BOX & LIVE SELLER INVENTORY ================= */

function ensureSellerPayoutQrSection() {
    const sellerQuick = document.getElementById("sellerQuickActions");
    if (!sellerQuick) return null;

    let box = document.getElementById("sellerPayoutQrBox");
    if (!box) {
        box = document.createElement("div");
        box.id = "sellerPayoutQrBox";
        box.className = "buyer-filter-card";
        box.style.cssText = "margin-top: 0; margin-bottom: 24px;";
        box.innerHTML = `
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
                <div>
                    <strong>📱 Seller Payout QR (Buyer Payment Receive)</strong>
                    <div style="font-size:12px;color:#4b5563;margin-top:2px;">
                        Buyer orders when paying directly to your UPI ID / Buyer ஆர்டர் பண்ணும்போது உங்க UPI ID-க்கு நேரடியா பணம் அனுப்ப இந்த QR காட்டும்.
                    </div>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                    <input
                        type="text"
                        id="sellerPayoutUpiInput"
                        placeholder="Enter Seller UPI ID (e.g. seller@okaxis)"
                        style="padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;min-width:210px;"
                    >
                    <button
                        type="button"
                        class="primary-btn"
                        onclick="saveSellerPayoutUpi()"
                        style="padding:8px 14px;"
                    >
                        Save Seller QR
                    </button>
                </div>
            </div>
            <div id="sellerPayoutQrPreview" style="margin-top:12px;display:flex;flex-wrap:wrap;align-items:center;gap:14px;"></div>
        `;
        sellerQuick.insertBefore(box, sellerQuick.firstChild);
    }

    const inputEl = document.getElementById("sellerPayoutUpiInput");
    if (inputEl && sellerPayoutUpi && !inputEl.value) {
        inputEl.value = sellerPayoutUpi;
    }

    renderSellerPayoutQrPreview();
    ensureSellerPublishedProductsBox();
    return box;
}

function ensureSellerPublishedProductsBox() {
    const sellerQuick = document.getElementById("sellerQuickActions");
    if (!sellerQuick) return null;

    let pubBox = document.getElementById("sellerPublishedProductsBox");
    if (!pubBox) {
        pubBox = document.createElement("div");
        pubBox.id = "sellerPublishedProductsBox";
        pubBox.className = "buyer-filter-card";
        pubBox.style.cssText = "margin-top: 16px; margin-bottom: 24px;";
        sellerQuick.appendChild(pubBox);
    }

    if (!customSellerProducts || customSellerProducts.length === 0) {
        pubBox.innerHTML = `
            <strong>🛒 Published Products (Cloud Live)</strong>
            <p style="margin:6px 0 0;font-size:13px;color:#6b7280;">No products published yet. Fill out the catalog/pricing details and click Publish Product.</p>
        `;
        return pubBox;
    }

    pubBox.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
            <strong>🛒 Published Products (${customSellerProducts.length} Live Across All Browsers)</strong>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;">
            ${customSellerProducts.map(prod => {
                const priceNum = Number(prod.price || 1250).toLocaleString("en-IN");
                const stockNum = Math.max(0, Number(prod.stock ?? 0));
                return `
                    <div style="padding:12px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
                        <div>
                            <div style="font-weight:700;font-size:14px;">${prod.name}</div>
                            <div style="font-size:12px;color:#4b5563;margin-top:2px;">${prod.subtitle || "Handcrafted · Verified Artisan"}</div>
                        </div>
                        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">
                            <strong>₹${priceNum}</strong>
                            <span>Stock: ${stockNum} pcs</span>
                            <button type="button" onclick="deleteCustomProduct('${prod.id}')" style="padding:4px 8px;border-radius:6px;border:1px solid #d1d5db;background:#f9fafb;cursor:pointer;">Remove</button>
                        </div>
                    </div>
                `;
            }).join("")}
        </div>
    `;

    return pubBox;
}

function saveSellerPayoutUpi() {
    const inputEl = document.getElementById("sellerPayoutUpiInput");
    const upiVal = (inputEl ? inputEl.value : "").trim();
    if (!upiVal || !upiVal.includes("@")) {
        alert("Please enter a valid Seller UPI ID / சரியான Seller UPI ID போடுங்க (உதாரணம்: name@okaxis).");
        return;
    }
    sellerPayoutUpi = upiVal;
    persistAllAppState();
    renderSellerPayoutQrPreview();
    alert("Seller UPI QR saved! / Seller UPI QR சேவ் ஆயிடுச்சு!");
}

function renderSellerPayoutQrPreview() {
    const previewEl = document.getElementById("sellerPayoutQrPreview");
    if (!previewEl) return;

    if (!sellerPayoutUpi) {
        previewEl.innerHTML = `<span style="font-size:12px;color:#92400e;">⚠️ Seller UPI ID not saved yet / இன்னும் Seller UPI ID சேவ் பண்ணல.</span>`;
        return;
    }

    const upiUri = `upi://pay?pa=${encodeURIComponent(sellerPayoutUpi)}&pn=${encodeURIComponent((currentUser && currentUser.name) || "KarigarAI Seller")}&cu=INR`;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(upiUri)}`;

    previewEl.innerHTML = `
        <img src="${qrUrl}" alt="Seller Payment QR" style="width:120px;height:120px;border-radius:8px;border:1px solid #e5e7eb;">
        <div style="font-size:13px;">
            <div><strong>Active Seller UPI:</strong> ${sellerPayoutUpi}</div>
            <div style="font-size:12px;color:#4b5563;margin-top:4px;">Buyers scan this QR to pay you directly / Buyer இந்த QR-ஐ ஸ்கேன் பண்ணி உங்களுக்கு நேரடியா காசு அனுப்புவான்.</div>
        </div>
    `;
}


/* ================= SELLER ORDER NOTIFICATIONS (READ / UNREAD) ================= */

function saveSellerNotifications() {
    try {
        localStorage.setItem("karigar_seller_notifications", JSON.stringify(sellerNotifications));
    } catch (e) {}
}

function addSellerNotification(title, detail) {
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const notifObj = {
        id: "notif_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
        title,
        detail,
        time: nowTime,
        read: false,
        createdAt: Date.now()
    };
    sellerNotifications.unshift(notifObj);
    saveSellerNotifications();
    renderSellerNotifications();

    const db = getFirestoreDb();
    if (db) {
        db.collection("notifications").doc(notifObj.id).set(notifObj).catch(() => {});
    }
}

function setNotificationFilter(filterType, buttonElem) {
    activeNotificationFilter = filterType;
    ["notifFilterAll", "notifFilterUnread", "notifFilterRead"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.remove("active");
    });
    if (buttonElem) buttonElem.classList.add("active");
    renderSellerNotifications();
}

function toggleNotificationReadState(notifId) {
    sellerNotifications = sellerNotifications.map(n =>
        n.id === notifId ? { ...n, read: !n.read } : n
    );
    saveSellerNotifications();
    renderSellerNotifications();
}

function markAllNotificationsRead() {
    sellerNotifications = sellerNotifications.map(n => ({ ...n, read: true }));
    saveSellerNotifications();
    renderSellerNotifications();
}

function renderSellerNotifications() {
    const listEl = document.getElementById("sellerNotificationsList");
    const badgeEl = document.getElementById("sellerUnreadBadge");
    if (!listEl) return;

    const unreadCount = sellerNotifications.filter(n => !n.read).length;
    if (badgeEl) {
        badgeEl.innerText = `${unreadCount} Unread`;
    }

    const filtered = sellerNotifications.filter(n => {
        if (activeNotificationFilter === "unread") return !n.read;
        if (activeNotificationFilter === "read") return n.read;
        return true;
    });

    if (filtered.length === 0) {
        listEl.innerHTML = `<p style="margin: 8px 0 0; color: #6b7280; font-size: 13px;">No notifications in this view.</p>`;
        return;
    }

    listEl.innerHTML = filtered.map(n => `
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px; background: ${n.read ? "#f9fafb" : "#fffbeb"}; border: 1px solid ${n.read ? "#e5e7eb" : "#f59e0b"};">
            <div>
                <strong style="font-size: 14px;">${n.title}</strong>
                <div style="font-size: 12px; color: #4b5563; margin-top: 2px;">${n.detail} · ${n.time}</div>
            </div>
            <button type="button" onclick="toggleNotificationReadState('${n.id}')" style="padding: 6px 10px; border-radius: 8px; border: 1px solid #d1d5db; background: #fff; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;">
                ${n.read ? "Mark Unread" : "Mark Read"}
            </button>
        </div>
    `).join("");
}

function saveSellerBulkSettings() {
    const moqVal = Math.max(1, Number(document.getElementById("sellerBulkMoqInput")?.value) || 20);
    const leadVal = Math.max(1, Number(document.getElementById("sellerBulkLeadInput")?.value) || 7);
    sellerBulkSettings = { moq: moqVal, leadDays: leadVal };
    try {
        localStorage.setItem("karigar_bulk_settings", JSON.stringify(sellerBulkSettings));
    } catch (e) {}
    renderSellerBulkOrders();
}

function updateBulkRequestStatus(reqId, nextStatus) {
    bulkOrdersList = bulkOrdersList.map(item =>
        item.id === reqId ? { ...item, status: nextStatus } : item
    );
    try {
        localStorage.setItem("karigar_bulk_orders", JSON.stringify(bulkOrdersList));
    } catch (e) {}
    renderSellerBulkOrders();
}

function renderSellerBulkOrders() {
    const moqDisplay = document.getElementById("sellerBulkMoqDisplay");
    const leadDisplay = document.getElementById("sellerBulkLeadDisplay");
    const countEl = document.getElementById("bulkRequestsCount");
    const accEl = document.getElementById("bulkAcceptedCount");
    const pendEl = document.getElementById("bulkPendingCount");
    const listEl = document.getElementById("sellerBulkRequestsList");

    if (moqDisplay) moqDisplay.innerText = `${sellerBulkSettings.moq} pcs`;
    if (leadDisplay) leadDisplay.innerText = `Estimated lead time: ${sellerBulkSettings.leadDays} days for wholesale orders.`;

    const accepted = bulkOrdersList.filter(r => r.status === "Accepted").length;
    const pending = bulkOrdersList.filter(r => r.status !== "Accepted").length;
    if (countEl) countEl.innerText = String(bulkOrdersList.length);
    if (accEl) accEl.innerText = String(accepted);
    if (pendEl) pendEl.innerText = String(pending);

    if (!listEl) return;
    if (bulkOrdersList.length === 0) {
        listEl.innerHTML = `<p style="color: #6b7280; font-size: 13px;">No bulk requests yet.</p>`;
        return;
    }

    listEl.innerHTML = bulkOrdersList.map(req => `
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px; border: 1px solid #e5e7eb; border-radius: 10px; background: #fff;">
            <div>
                <strong>${req.target} (${req.qty} pcs)</strong>
                <div style="font-size: 12px; color: #4b5563;">Buyer: ${req.buyerName} · ${req.notes} · Status: <strong>${req.status}</strong></div>
            </div>
            <button type="button" onclick="updateBulkRequestStatus('${req.id}', 'Accepted')" style="padding: 7px 12px; border-radius: 8px; border: none; background: #166534; color: #fff; font-weight: 600; cursor: pointer;">
                Accept
            </button>
        </div>
    `).join("");
}

function openBulkOrderModal(targetName) {
    const modal = document.getElementById("bulkOrderModal");
    const targetInput = document.getElementById("bulkTargetName");
    if (targetInput) targetInput.value = targetName || "Custom Bulk Sourcing";
    if (modal) modal.classList.remove("hidden");
}

function closeBulkOrderModal() {
    const modal = document.getElementById("bulkOrderModal");
    if (modal) modal.classList.add("hidden");
}

function handleBulkOrderSubmit(event) {
    event.preventDefault();
    const target = document.getElementById("bulkTargetName")?.value || "Bulk Craft Order";
    const qty = Math.max(1, Number(document.getElementById("bulkQtyInput")?.value) || 20);
    const notes = document.getElementById("bulkNotesInput")?.value.trim() || "";
    const buyerName = (currentUser && currentUser.name) || "Retailer Buyer";

    const newBulkReq = {
        id: "bulk_" + Date.now(),
        target,
        qty,
        notes,
        buyerName,
        status: "Pending"
    };

    bulkOrdersList.unshift(newBulkReq);
    try {
        localStorage.setItem("karigar_bulk_orders", JSON.stringify(bulkOrdersList));
    } catch (e) {}

    addSellerNotification(
        `New Bulk Quote Request (${qty} pcs)`,
        `${buyerName} requested ${qty} pcs for "${target}" — ${notes}`
    );

    renderSellerBulkOrders();
    closeBulkOrderModal();

    alert(
        `📦 Bulk Request Sent! / பல்க் ஆர்டர் அனுப்பியாச்சு!\n\n` +
        `Target: ${target}\n` +
        `Quantity: ${qty} pcs`
    );
}


/* ================= USER AUTH, SMART OTP, ADDRESS & ROLE LOCK ================= */

let selectedRoleInModal = "seller";

function ensureBuyerAddressFieldInModal() {
    const submitBtn = document.getElementById("authSubmitBtn");
    const form = document.querySelector("#authModal .auth-form");
    if (!form || !submitBtn) return null;

    let wrap = document.getElementById("buyerDeliveryAddressBlock");
    if (!wrap) {
        wrap = document.createElement("div");
        wrap.id = "buyerDeliveryAddressBlock";
        wrap.style.cssText = "margin-top: 12px; text-align: left; display: none;";
        wrap.innerHTML = `
            <label for="buyerDeliveryAddressInput" style="display: block; margin-bottom: 6px;">
                Delivery Address (Required for Buyer / Buyer கட்டாயம் போடணும்)
            </label>
            <textarea
                id="buyerDeliveryAddressInput"
                rows="2"
                placeholder="Enter full delivery address / முழு டெலிவரி அட்ரஸ் போடுங்க..."
                style="width: 100%; padding: 10px; border: 1px solid #d1d5db; border-radius: 10px; box-sizing: border-box; font-family: inherit;"
            ></textarea>
        `;
        form.insertBefore(wrap, submitBtn);
    }

    const inputEl = document.getElementById("buyerDeliveryAddressInput");
    if (inputEl && currentUser && currentUser.deliveryAddress && !inputEl.value) {
        inputEl.value = currentUser.deliveryAddress;
    }
    return wrap;
}

function resetOtpState(message = "") {
    generatedEmailOtp = null;
    otpExpiryTime = 0;
    isEmailOtpVerified = false;
    lastOtpEmail = "";

    const otpInput = document.getElementById("otpInput");
    const otpRow = document.getElementById("otpVerifyRow");
    const statusText = document.getElementById("otpStatusText");

    if (otpInput) otpInput.value = "";
    if (otpRow) otpRow.style.display = "none";
    if (statusText) {
        statusText.style.color = "#6b7280";
        statusText.innerText = message;
    }
}

function openAuthModal() {
    ensureBuyerAddressFieldInModal();

    if (karigarWallet.lockedRole) {
        const roleUpper = karigarWallet.lockedRole.toUpperCase();
        alert(
            `Account locked as ${roleUpper}! Sellers cannot switch to Buyer, and Buyers cannot switch to Seller.\n` +
            `உங்க அக்கவுண்ட் ${roleUpper} role-ல லாக் ஆயிடுச்சு! Seller-ஆ இருந்தா Buyer பக்கத்துக்கு போக முடியாது; Buyer-ஆ இருந்தா Seller பக்கத்துக்கு போக முடியாது.`
        );
        return;
    }

    const modal = document.getElementById("authModal");
    if (modal) {
        modal.classList.remove("hidden");
        selectRole(selectedRoleInModal || "seller");
        resetOtpState("First time login: click Send OTP. Repeat login with verified email skips OTP / முதல் தடவைக்கு OTP; அடுத்த தடவை கேட்காது.");
    }
}

function closeAuthModal() {
    if (!currentUser || !karigarWallet.lockedRole || !isEmailOtpVerified) {
        alert(
            "Please complete login first before entering KarigarAI.\n" +
            "முதல்ல லாகின் ஆனதுக்கு அப்புறம் தான் KarigarAI உள்ள போக முடியும்!"
        );
        const modal = document.getElementById("authModal");
        if (modal) modal.classList.remove("hidden");
        return;
    }
    const modal = document.getElementById("authModal");
    if (modal) modal.classList.add("hidden");
}

function selectRole(role) {
    ensureBuyerAddressFieldInModal();

    if (karigarWallet.lockedRole && role !== karigarWallet.lockedRole) {
        const roleUpper = karigarWallet.lockedRole.toUpperCase();
        alert(`Role already locked as ${roleUpper} / ${roleUpper} role-ல லாக் ஆயிடுச்சு.`);
        return;
    }

    selectedRoleInModal = role;
    const sellerCard = document.getElementById("roleCardSeller");
    const buyerCard = document.getElementById("roleCardBuyer");
    const submitBtn = document.getElementById("authSubmitBtn");
    const nameInput = document.getElementById("authUserName");
    const aadhaarBlock = document.getElementById("sellerAadhaarBlock");
    const buyerAddrBlock = document.getElementById("buyerDeliveryAddressBlock");

    if (role === "seller") {
        if (sellerCard) sellerCard.classList.add("active");
        if (buyerCard) buyerCard.classList.remove("active");
        if (aadhaarBlock) aadhaarBlock.classList.remove("hidden");
        if (buyerAddrBlock) buyerAddrBlock.style.display = "none";
        if (submitBtn) submitBtn.innerText = "✦ Enter KarigarAI as Seller";
        if (nameInput && (!nameInput.value || nameInput.value.includes("Buyer") || nameInput.value.includes("Retailer"))) {
            nameInput.value = "Ramesh Kumar (Artisan)";
        }
    } else {
        if (buyerCard) buyerCard.classList.add("active");
        if (sellerCard) sellerCard.classList.remove("active");
        if (aadhaarBlock) aadhaarBlock.classList.add("hidden");
        if (buyerAddrBlock) buyerAddrBlock.style.display = "block";
        if (submitBtn) submitBtn.innerText = "🛍 Enter KarigarAI as Buyer";
        if (nameInput && (!nameInput.value || nameInput.value.includes("Artisan"))) {
            nameInput.value = "Priya Sharma (Craft Boutique Buyer)";
        }
    }
}

function checkImageSharpness(imgElement) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const width = 400;
    const scale = width / (imgElement.naturalWidth || imgElement.width || 400);
    const height = Math.round((imgElement.naturalHeight || imgElement.height || 300) * scale);

    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(imgElement, 0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height).data;
    const gray = new Float32Array(width * height);

    for (let i = 0, j = 0; i < imgData.length; i += 4, j++) {
        gray[j] = 0.299 * imgData[i] + 0.587 * imgData[i + 1] + 0.114 * imgData[i + 2];
    }

    let sum = 0;
    let sumSq = 0;
    let count = 0;

    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const idx = y * width + x;
            const laplacian =
                gray[idx - width] +
                gray[idx - 1] -
                4 * gray[idx] +
                gray[idx + 1] +
                gray[idx + width];
            sum += laplacian;
            sumSq += laplacian * laplacian;
            count++;
        }
    }

    const mean = sum / count;
    return sumSq / count - mean * mean;
}

async function checkCardFaceClear(imgElement) {
    if ("FaceDetector" in window) {
        try {
            const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 2 });
            const faces = await detector.detect(imgElement);
            return faces.length > 0;
        } catch (e) {
            return true;
        }
    }
    return true;
}

function showAadhaarError(message) {
    const promptEl = document.getElementById("sellerAadhaarPrompt");
    const selectedEl = document.getElementById("sellerAadhaarSelected");
    const errorEl = document.getElementById("sellerAadhaarError");
    const dropzone = document.getElementById("sellerAadhaarDropzone");

    isSellerAadhaarValid = false;
    if (promptEl) promptEl.style.display = "block";
    if (selectedEl) selectedEl.style.display = "none";
    if (dropzone) dropzone.style.borderColor = "#dc2626";
    if (errorEl) {
        errorEl.style.display = "block";
        errorEl.innerText = message;
    }
    alert(message);
}

async function handleSellerAadhaarChange(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const promptEl = document.getElementById("sellerAadhaarPrompt");
    const selectedEl = document.getElementById("sellerAadhaarSelected");
    const errorEl = document.getElementById("sellerAadhaarError");
    const dropzone = document.getElementById("sellerAadhaarDropzone");

    isSellerAadhaarValid = false;
    if (errorEl) errorEl.style.display = "none";

    if (!file.type.startsWith("image/")) {
        showAadhaarError("Upload a clear JPG/PNG card image / சரியான JPG அல்லது PNG ID/Aadhaar கார்டு போட்டோவை அப்லோட் பண்ணுங்க.");
        event.target.value = "";
        return;
    }

    if (promptEl) promptEl.style.display = "none";
    if (selectedEl) {
        selectedEl.style.display = "block";
        selectedEl.style.color = "#8b6528";
        selectedEl.innerHTML = "⏳ Verifying card clarity & details / கார்டு சரிபார்க்கப்படுது...";
    }

    try {
        const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });

        const imgElem = await loadImageElement(dataUrl);

        const sharpnessScore = checkImageSharpness(imgElem);
        if (sharpnessScore < 65) {
            showAadhaarError("Image is blurry / போட்டோ மங்கலா இருக்கு. தெளிவான கார்டு போட்டோ போடுங்க.");
            event.target.value = "";
            return;
        }

        const hasClearFace = await checkCardFaceClear(imgElem);
        if (!hasClearFace) {
            showAadhaarError("Photo on card is not clear / கார்டுல இருக்குற போட்டோ தெளிவா இல்ல.");
            event.target.value = "";
            return;
        }

        // If Tesseract OCR script isn't loaded/available, accept verified clear card image
        if (typeof Tesseract === "undefined") {
            isSellerAadhaarValid = true;
            if (dropzone) dropzone.style.borderColor = "#166534";
            if (selectedEl) {
                selectedEl.style.display = "block";
                selectedEl.style.color = "#166534";
                selectedEl.innerHTML = `✓ Verified Card Image: <span id="sellerAadhaarFileName">${file.name}</span>`;
            }
            return;
        }

        const ocrResult = await Tesseract.recognize(dataUrl, "eng");
        const rawText = (ocrResult.data.text || "").toLowerCase();

        const hasCardKeywords =
            rawText.includes("government of india") ||
            rawText.includes("unique identification") ||
            rawText.includes("aadhaar") ||
            rawText.includes("aadhar") ||
            rawText.includes("dob") ||
            rawText.includes("year of birth") ||
            rawText.includes("male") ||
            rawText.includes("female");

        const hasIdNumberPattern =
            /\b\d{4}\s?\d{4}\s?\d{4}\b/.test(rawText) ||
            /\b[x*]{4}\s?[x*]{4}\s?\d{4}\b/i.test(rawText);

        if (!hasCardKeywords && !hasIdNumberPattern) {
            showAadhaarError("Invalid card photo / சாதாரண போட்டோ ஏத்துக்கப்படாது. சரியான ID / Aadhaar கார்டு போட்டோ போடுங்க.");
            event.target.value = "";
            return;
        }

        isSellerAadhaarValid = true;
        if (dropzone) dropzone.style.borderColor = "#166534";
        if (selectedEl) {
            selectedEl.style.display = "block";
            selectedEl.style.color = "#166534";
            selectedEl.innerHTML = `✓ Verified Valid Card: <span id="sellerAadhaarFileName">${file.name}</span>`;
        }
    } catch (err) {
        console.error("ID verification error:", err);
        showAadhaarError("Could not read image / படத்தை படிக்க முடியல. சரியான கார்டு போட்டோ போடுங்க.");
        event.target.value = "";
    }
}

async function sendEmailOtp() {
    const contactInput = document.getElementById("authUserContact");
    const nameInput = document.getElementById("authUserName");
    const statusText = document.getElementById("otpStatusText");
    const sendBtn = document.getElementById("sendOtpBtn");
    const otpRow = document.getElementById("otpVerifyRow");

    const email = contactInput ? contactInput.value.trim() : "";
    const userName = nameInput ? nameInput.value.trim() : "KarigarAI User";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        alert("Enter a valid email address first / முதல்ல சரியான ஈமெயில் ஐடி போடுங்க.");
        if (contactInput) contactInput.focus();
        return;
    }

    if (!GOOGLE_OTP_SCRIPT_URL) {
        alert("Google Apps Script Web App URL missing.");
        return;
    }

    generatedEmailOtp = Math.floor(100000 + Math.random() * 900000).toString();
    otpExpiryTime = Date.now() + 5 * 60 * 1000;
    isEmailOtpVerified = false;
    lastOtpEmail = email.toLowerCase();

    if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.innerText = "Sending...";
    }
    if (statusText) {
        statusText.style.color = "#6b7280";
        statusText.innerText = "Sending 6-digit OTP to " + email + " / OTP அனுப்பப்படுது...";
    }

    try {
        const payload = JSON.stringify({
            email: email,
            otp: generatedEmailOtp,
            name: userName
        });

        try {
            const res = await fetch(GOOGLE_OTP_SCRIPT_URL, {
                method: "POST",
                headers: { "Content-Type": "text/plain" },
                body: payload
            });
            if (res.ok) {
                const resultJson = await res.json().catch(() => null);
                if (resultJson && resultJson.status === "error") {
                    throw new Error(resultJson.message || "Apps Script returned error");
                }
            }
        } catch (corsOrNetErr) {
            await fetch(GOOGLE_OTP_SCRIPT_URL, {
                method: "POST",
                mode: "no-cors",
                headers: { "Content-Type": "text/plain" },
                body: payload
            });
        }

        if (otpRow) otpRow.style.display = "flex";
        if (statusText) {
            statusText.style.color = "#166534";
            statusText.innerText = "✓ OTP sent to " + email + " / OTP அனுப்பியாச்சு. Verify OTP அமுக்குங்க.";
        }
        if (sendBtn) sendBtn.innerText = "Resend OTP";
    } catch (error) {
        console.error("OTP send error:", error);
        if (statusText) {
            statusText.style.color = "#dc2626";
            statusText.innerText = "OTP error / OTP அனுப்ப முடியல: " + error.message;
        }
        if (sendBtn) sendBtn.innerText = "Send OTP";
    } finally {
        if (sendBtn) sendBtn.disabled = false;
    }
}

function verifyEmailOtp() {
    const otpInput = document.getElementById("otpInput");
    const statusText = document.getElementById("otpStatusText");
    const contactInput = document.getElementById("authUserContact");
    const enteredOtp = otpInput ? otpInput.value.trim() : "";

    if (!generatedEmailOtp) {
        alert("Click 'Send OTP' first / முதல்ல 'Send OTP' பட்டனை அமுக்குங்க.");
        return;
    }

    if (Date.now() > otpExpiryTime) {
        isEmailOtpVerified = false;
        if (statusText) {
            statusText.style.color = "#dc2626";
            statusText.innerText = "✗ OTP expired / OTP நேரம் முடிஞ்சிருச்சு. Resend OTP அமுக்குங்க.";
        }
        return;
    }

    if (enteredOtp === generatedEmailOtp) {
        isEmailOtpVerified = true;
        const currentEmail = contactInput ? contactInput.value.trim().toLowerCase() : lastOtpEmail;
        lastOtpEmail = currentEmail;
        if (currentEmail) markEmailAsVerified(currentEmail);
        if (statusText) {
            statusText.style.color = "#166534";
            statusText.innerText = "✓ OTP Approved! / OTP அப்ரூவ் ஆயிடுச்சு! இப்ப உள்ள போகலாம்.";
        }
    } else {
        isEmailOtpVerified = false;
        if (statusText) {
            statusText.style.color = "#dc2626";
            statusText.innerText = "✗ Invalid 6-digit OTP / தப்பான OTP. சரியான கோடை போடுங்க.";
        }
    }
}

async function handleGoogleAuthUser(user) {
    if (!user) return;
    const displayName = user.displayName || "KarigarAI User";
    const email = (user.email || "").trim();

    const nameInput = document.getElementById("authUserName");
    const contactInput = document.getElementById("authUserContact");
    if (nameInput) nameInput.value = displayName;
    if (contactInput) contactInput.value = email;

    if (!email) {
        alert("Google email not found / Google ஈமெயில் கிடைக்கல.");
        return;
    }

    if (isEmailAlreadyVerified(email)) {
        isEmailOtpVerified = true;
        lastOtpEmail = email.toLowerCase();
        const addrInput = document.getElementById("buyerDeliveryAddressInput");
        const addrVal = addrInput ? addrInput.value.trim() : "";
        if (selectedRoleInModal === "buyer" && !addrVal) {
            alert("Delivery Address is required for Buyer / Buyer-க்கு Delivery Address போடுங்க.");
            return;
        }
        applyUserLogin(selectedRoleInModal, displayName, email, addrVal);
        const modal = document.getElementById("authModal");
        if (modal) modal.classList.add("hidden");
        return;
    }

    isEmailOtpVerified = false;
    const statusText = document.getElementById("otpStatusText");
    if (statusText) {
        statusText.style.color = "#8b6528";
        statusText.innerText = "Sending OTP to " + email + " / OTP அனுப்பப்படுது...";
    }

    await sendEmailOtp();
    const otpInput = document.getElementById("otpInput");
    if (otpInput) otpInput.focus();
}

async function loginWithGoogle() {
    if (typeof firebase === "undefined" || !firebase.apps.length) {
        alert("Firebase SDK not initialized / Firebase இன்னும் லோட் ஆகல.");
        return;
    }

    const provider = new firebase.auth.GoogleAuthProvider();

    try {
        const result = await firebase.auth().signInWithPopup(provider);
        await handleGoogleAuthUser(result.user);
    } catch (error) {
        if (
            error &&
            (error.code === "auth/popup-blocked" ||
                error.code === "auth/operation-not-supported-in-this-environment" ||
                error.code === "auth/popup-closed-by-user")
        ) {
            await firebase.auth().signInWithRedirect(provider);
            return;
        }
        console.error("Google Sign-In Error:", error);
        alert("Google Sign-In failed: " + error.message);
    }
}

function quickLogin(role) {
    ensureBuyerAddressFieldInModal();

    if (karigarWallet.lockedRole && role !== karigarWallet.lockedRole) {
        const roleUpper = karigarWallet.lockedRole.toUpperCase();
        alert(`Role already locked as ${roleUpper} / ${roleUpper} role-ல லாக் ஆயிடுச்சு.`);
        return;
    }

    selectRole(role);
    const nameInput = document.getElementById("authUserName");
    const contactInput = document.getElementById("authUserContact");
    const addrInput = document.getElementById("buyerDeliveryAddressInput");

    if (role === "seller") {
        if (nameInput) nameInput.value = "Ramesh Kumar (Artisan)";
        if (contactInput && !contactInput.value.trim()) contactInput.value = "demo.seller@karigarai.in";
    } else {
        if (nameInput) nameInput.value = "Priya Sharma (Craft Boutique Buyer)";
        if (contactInput && !contactInput.value.trim()) contactInput.value = "demo.buyer@karigarai.in";
        if (addrInput && !addrInput.value.trim()) {
            addrInput.value = "Anna Nagar, Chennai, Tamil Nadu";
        }
    }

    const emailVal = contactInput ? contactInput.value.trim() : "";
    const alreadyVerified = isEmailAlreadyVerified(emailVal);

    if (!alreadyVerified && (!isEmailOtpVerified || lastOtpEmail !== emailVal.toLowerCase())) {
        alert(
            "First time login: click 'Send OTP' and verify the 6-digit OTP.\n" +
            "முதல் தடவை லாகின்: 'Send OTP' அமுக்கி OTP வெரிஃபை பண்ணுங்க (அடுத்த தடவை OTP கேட்காது)."
        );
        sendEmailOtp();
        return;
    }

    isEmailOtpVerified = true;
    lastOtpEmail = emailVal.toLowerCase();

    if (role === "buyer") {
        const addrVal = addrInput ? addrInput.value.trim() : "";
        if (!addrVal) {
            alert("Delivery Address is required for Buyer / Buyer லாகின்-க்கு Delivery Address போடுங்க.");
            return;
        }
        applyUserLogin(role, nameInput.value.trim(), emailVal, addrVal);
    } else {
        applyUserLogin(role, nameInput.value.trim(), emailVal, "");
    }

    const modal = document.getElementById("authModal");
    if (modal) modal.classList.add("hidden");
}

function handleAuthSubmit(event) {
    event.preventDefault();
    ensureBuyerAddressFieldInModal();

    const nameInput = document.getElementById("authUserName");
    const contactInput = document.getElementById("authUserContact");
    const otpInput = document.getElementById("otpInput");
    const addrInput = document.getElementById("buyerDeliveryAddressInput");

    const name = nameInput ? nameInput.value.trim() : "";
    const contact = contactInput ? contactInput.value.trim() : "";
    const normalizedEmail = contact.toLowerCase();

    if (!name) {
        alert("Please enter your name / உங்க பேரை போடுங்க.");
        return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
        alert("Please enter a valid email address / சரியான ஈமெயில் ஐடி போடுங்க.");
        return;
    }

    const alreadyVerified = isEmailAlreadyVerified(normalizedEmail);

    if (!alreadyVerified) {
        if (!isEmailOtpVerified || normalizedEmail !== lastOtpEmail) {
            if (generatedEmailOtp && otpInput && otpInput.value.trim() === generatedEmailOtp && Date.now() <= otpExpiryTime) {
                isEmailOtpVerified = true;
                lastOtpEmail = normalizedEmail;
                markEmailAsVerified(normalizedEmail);
            } else {
                alert(
                    "Please click 'Send OTP' and verify the OTP for first-time login.\n" +
                    "முதல் தடவை லாகினுக்கு 'Send OTP' அமுக்கி OTP வெரிஃபை பண்ணுங்க."
                );
                return;
            }
        } else {
            markEmailAsVerified(normalizedEmail);
        }
    } else {
        isEmailOtpVerified = true;
        lastOtpEmail = normalizedEmail;
    }

    const effectiveRole = karigarWallet.lockedRole || selectedRoleInModal;

    if (effectiveRole === "seller" && !karigarWallet.lockedRole && !isSellerAadhaarValid) {
        alert(
            "Please upload a valid ID / Aadhaar card photo to enter as Seller.\n" +
            "Seller-ஆ உள்ள போக சரியான ID / Aadhaar கார்டு போட்டோ போடுங்க."
        );
        return;
    }

    let deliveryAddress = "";
    if (effectiveRole === "buyer") {
        deliveryAddress = addrInput ? addrInput.value.trim() : "";
        if (!deliveryAddress) {
            alert(
                "Delivery Address is required to enter as Buyer.\n" +
                "Buyer-ஆ உள்ள போக Delivery Address கட்டாயம் போடுங்க."
            );
            if (addrInput) addrInput.focus();
            return;
        }
    }

    applyUserLogin(effectiveRole, name, contact, deliveryAddress);
    const modal = document.getElementById("authModal");
    if (modal) modal.classList.add("hidden");
}

function applyUserLogin(role, name, contact, deliveryAddress = "") {
    const finalRole = karigarWallet.lockedRole || role;
    if (!karigarWallet.lockedRole) {
        karigarWallet.lockedRole = finalRole;
    }

    isEmailOtpVerified = true;
    currentUser = {
        role: finalRole,
        name,
        contact,
        deliveryAddress
    };

    persistAllAppState();
    updateUIRole();
    startRealtimeFirestoreProductsSync();

    const roleName = finalRole === "seller" ? "Artisan / Seller" : "Buyer / Retailer";
    alert(
        `Welcome, ${name}!\n\n` +
        `Logged in as ${roleName} (Role Locked / லாக் ஆயிடுச்சு).`
    );
}

function updateUIRole() {
    ensureBuyerAddressFieldInModal();

    if (karigarWallet.lockedRole && isEmailOtpVerified && currentUser) {
        currentUser.role = karigarWallet.lockedRole;
    } else if (!isEmailOtpVerified) {
        currentUser = null;
    }

    if (!currentUser) {
        const modal = document.getElementById("authModal");
        if (modal) {
            modal.classList.remove("hidden");
            selectRole(karigarWallet.lockedRole || selectedRoleInModal || "seller");
        }
        renderKarigarTopRightBox();
        return;
    }

    const isSeller = currentUser.role === "seller";
    const avatar = document.getElementById("headerAvatar");
    const userName = document.getElementById("headerUserName");
    const roleBadge = document.getElementById("headerRoleBadge");
    const notifText = document.getElementById("roleNotifText");
    const notifIcon = document.getElementById("notifIcon");
    const heroBadge = document.getElementById("heroBadge");
    const heroTitle = document.getElementById("heroTitle");
    const heroSubtitle = document.getElementById("heroSubtitle");
    const heroBtn = document.getElementById("heroActionBtn");
    const heroCardOne = document.getElementById("heroCardOne");
    const heroCardTwo = document.getElementById("heroCardTwo");
    const inventoryEyebrow = document.getElementById("inventoryEyebrow");
    const inventoryTitle = document.getElementById("inventoryTitle");

    if (avatar) avatar.innerText = isSeller ? "A" : "B";
    if (userName) userName.innerText = isSeller ? "Artisan" : "Retailer";
    if (roleBadge) {
        roleBadge.innerText = isSeller ? "Seller (Locked)" : "Buyer (Locked)";
        roleBadge.style.color = isSeller ? "#8b6528" : "#2f6f4e";
    }

    if (notifIcon) notifIcon.innerText = isSeller ? "✦" : "🛍";
    if (notifText) {
        const addrInfo = !isSeller && currentUser.deliveryAddress
            ? ` · Delivery Address: <strong>${currentUser.deliveryAddress}</strong>`
            : "";
        notifText.innerHTML = isSeller
            ? `Logged in as <strong>${currentUser.name} (Seller Locked)</strong>. AI creator studio, dynamic pricing, and cataloger are active.`
            : `Logged in as <strong>${currentUser.name} (Buyer Locked)</strong>${addrInfo}. Showing available handmade crafts.`;
    }

    if (heroBadge) {
        heroBadge.innerHTML = isSeller
            ? `<span>✦</span> AI-POWERED BUSINESS MANAGER`
            : `<span>🛍</span> HANDMADE MARKETPLACE`;
    }

    if (heroTitle) {
        heroTitle.innerHTML = isSeller
            ? `Turn your craft<br>into a <span>digital business.</span>`
            : `Discover authentic crafts<br><span>directly from Indian artisans.</span>`;
    }

    if (heroSubtitle) {
        heroSubtitle.innerText = isSeller
            ? `Create professional product listings, discover competitive prices and reach buyers across India — with the power of AI.`
            : `Discover authentic handmade crafts from skilled artisans across India with transparent pricing and direct ordering.`;
    }

    if (heroBtn) {
        heroBtn.innerHTML = isSeller
            ? `<span>＋</span> Add New Product`
            : `<span>🛍</span> Explore Available Products`;
    }

    if (heroCardOne) {
        heroCardOne.innerHTML = isSeller
            ? `<span>✦</span> AI Catalog<strong>Generated</strong>`
            : `<span>✦</span> Verified<strong>500+ Makers</strong>`;
    }

    if (heroCardTwo) {
        heroCardTwo.innerHTML = isSeller
            ? `<span>₹</span> Smart Price<strong>₹1,250</strong>`
            : `<span>🤝</span> Direct<strong>0% Commission</strong>`;
    }

    if (inventoryEyebrow) inventoryEyebrow.innerText = isSeller ? "YOUR INVENTORY" : "AUTHENTIC CATALOG";
    if (inventoryTitle) inventoryTitle.innerText = isSeller ? "My Products" : "Available Handmade Crafts";

    document.querySelectorAll(".seller-only").forEach(el => {
        if (isSeller) {
            el.classList.remove("hidden");
        } else {
            el.classList.add("hidden");
        }
    });

    document.querySelectorAll(".buyer-only").forEach(el => {
        if (!isSeller) {
            el.classList.remove("hidden");
        } else {
            el.classList.add("hidden");
        }
    });

    if (isSeller) {
        ensureSellerPayoutQrSection();
    } else {
        hideAllWorkspaces();
    }

    renderCustomProductsToBuyerGrid();
    renderSellerBulkOrders();
    renderSellerNotifications();
    renderKarigarTopRightBox();
}

function handleHeroAction() {
    if (!currentUser) {
        openAuthModal();
        return;
    }
    if (currentUser.role === "seller") {
        openStudio();
    } else {
        const prodSec = document.getElementById("buyerFilterSection") || document.getElementById("productsSection");
        if (prodSec) {
            prodSec.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }
}


/* ================= TOP-RIGHT RECHARGE BOX + 9 FREE + UNCAPPED 2% COMMISSION ================= */

function calcUncappedTwoPercent(price) {
    const amt = Math.max(0, Number(price) || 0);
    return Math.ceil(amt * KARIGAR_COMMISSION_RATE);
}

function ensureTopRightRechargeBox() {
    const navRight = document.querySelector(".nav-right");
    if (!navRight) return null;

    let box = document.getElementById("karigarTopRechargeBox");
    if (!box) {
        box = document.createElement("button");
        box.type = "button";
        box.id = "karigarTopRechargeBox";
        box.onclick = () => openKarigarRechargeModal();
        box.style.cssText =
            "padding:8px 12px;border-radius:10px;border:1px solid #d49b35;" +
            "background:#fef7e8;color:#7c4a03;font-weight:700;font-size:12px;" +
            "cursor:pointer;line-height:1.25;text-align:right;white-space:nowrap;";
        navRight.insertBefore(box, navRight.firstChild);
    }
    return box;
}

function renderKarigarTopRightBox() {
    const box = ensureTopRightRechargeBox();
    if (!box) return;

    const isSeller = currentUser && currentUser.role === "seller";
    if (!isSeller) {
        box.style.display = "none";
        return;
    }

    box.style.display = "inline-block";
    const freeLeft = Math.max(0, KARIGAR_FREE_ORDERS - karigarWallet.completedSellerOrders);
    const nextFee = calcUncappedTwoPercent(karigarWallet.pendingOrderPrice);

    if (karigarWallet.completedSellerOrders < KARIGAR_FREE_ORDERS) {
        box.style.background = "#ecfdf5";
        box.style.borderColor = "#10b981";
        box.style.color = "#065f46";
        box.innerHTML = `🎁 Free: ${freeLeft}/${KARIGAR_FREE_ORDERS} left<br><span style="font-size:11px;font-weight:600;">Wallet ₹${karigarWallet.walletBalance} · Top Up</span>`;
        return;
    }

    const shortfall = Math.max(0, nextFee - karigarWallet.walletBalance);
    if (shortfall > 0) {
        box.style.background = "#fef2f2";
        box.style.borderColor = "#dc2626";
        box.style.color = "#991b1b";
        box.innerHTML = `⚠️ Recharge ₹${shortfall}<br><span style="font-size:11px;font-weight:600;">Wallet ₹${karigarWallet.walletBalance} / Need ₹${nextFee}</span>`;
    } else {
        box.style.background = "#eff6ff";
        box.style.borderColor = "#2563eb";
        box.style.color = "#1e40af";
        box.innerHTML = `💳 Wallet: ₹${karigarWallet.walletBalance}<br><span style="font-size:11px;font-weight:600;">2% Active · Recharge +</span>`;
    }
}

function ensureKarigarRechargeModal() {
    let modal = document.getElementById("karigarRechargeModal");
    if (modal) return modal;

    modal = document.createElement("div");
    modal.id = "karigarRechargeModal";
    modal.style.cssText =
        "display:none;position:fixed;inset:0;background:rgba(0,0,0,0.65);" +
        "z-index:9999;align-items:center;justify-content:center;padding:16px;";

    modal.innerHTML = `
        <div style="background:#fff;color:#111827;border-radius:14px;max-width:380px;width:100%;padding:20px;position:relative;box-shadow:0 20px 40px rgba(0,0,0,0.25);">
            <button type="button" onclick="closeKarigarRechargeModal()" style="position:absolute;top:12px;right:14px;background:none;border:none;font-size:20px;cursor:pointer;">×</button>
            <h3 style="margin:0 0 6px;">Recharge Commission Wallet</h3>
            <p id="karigarRechargeInfo" style="margin:0 0 12px;font-size:13px;color:#4b5563;"></p>

            <div id="karigarTopupPills" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;"></div>

            <div style="text-align:center;background:#f9fafb;padding:12px;border-radius:10px;margin-bottom:12px;">
                <img id="karigarQrImg" alt="UPI Scanner" style="width:165px;height:165px;border-radius:8px;">
                <div style="margin-top:8px;font-size:13px;">UPI ID: <strong>${KARIGAR_UPI_ID}</strong></div>
                <a id="karigarUpiLink" href="#" style="display:inline-block;margin-top:8px;padding:7px 14px;background:#16a34a;color:#fff;border-radius:8px;text-decoration:none;font-size:12px;font-weight:700;">
                    Open UPI App
                </a>
            </div>

            <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Enter 12-Digit UTR / Ref No.:</label>
            <input type="text" id="karigarUtrInput" maxlength="12" placeholder="e.g., 435198274610" style="width:100%;padding:10px;border:1px solid #d1d5db;border-radius:8px;margin-bottom:10px;box-sizing:border-box;">
            <button type="button" onclick="confirmKarigarRecharge()" style="width:100%;padding:11px;border:none;border-radius:8px;background:#2563eb;color:#fff;font-weight:700;cursor:pointer;">
                Confirm Recharge (<span id="karigarConfirmAmt">₹200</span>)
            </button>
        </div>
    `;

    document.body.appendChild(modal);
    return modal;
}

function setKarigarTopupAmount(amt) {
    karigarSelectedTopup = Math.max(1, Number(amt) || 100);
    const confirmEl = document.getElementById("karigarConfirmAmt");
    if (confirmEl) confirmEl.innerText = `₹${karigarSelectedTopup.toLocaleString("en-IN")}`;

    const note = encodeURIComponent("KarigarAI Commission Wallet");
    const uri = `upi://pay?pa=${KARIGAR_UPI_ID}&pn=${encodeURIComponent(KARIGAR_UPI_NAME)}&am=${karigarSelectedTopup}&cu=INR&tn=${note}`;
    const img = document.getElementById("karigarQrImg");
    const link = document.getElementById("karigarUpiLink");
    if (img) img.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(uri)}`;
    if (link) link.href = uri;
}

function openKarigarRechargeModal(requiredFee = null) {
    const modal = ensureKarigarRechargeModal();
    const fee = requiredFee !== null ? requiredFee : calcUncappedTwoPercent(karigarWallet.pendingOrderPrice);
    const shortfall = Math.max(100, fee - karigarWallet.walletBalance);
    karigarNeededTopup = shortfall;

    const infoEl = document.getElementById("karigarRechargeInfo");
    if (infoEl) {
        infoEl.innerHTML =
            `First 9 orders are 0% commission. From Order 10+, commission is <strong>2% of product price</strong> (uncapped). ` +
            `Current wallet: <strong>₹${karigarWallet.walletBalance}</strong> · Needed for order: <strong>₹${fee}</strong>.`;
    }

    const pillsWrap = document.getElementById("karigarTopupPills");
    if (pillsWrap) {
        const presets = [shortfall, 200, 500, 1000, 2000].filter((v, i, arr) => v > 0 && arr.indexOf(v) === i);
        pillsWrap.innerHTML = "";
        presets.forEach(amt => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.innerText = `₹${amt.toLocaleString("en-IN")}`;
            btn.style.cssText = "flex:1 1 60px;padding:7px;border:1px solid #d1d5db;border-radius:8px;background:#f9fafb;font-weight:700;cursor:pointer;";
            btn.onclick = () => setKarigarTopupAmount(amt);
            pillsWrap.appendChild(btn);
        });
    }

    setKarigarTopupAmount(shortfall);
    modal.style.display = "flex";
}

function closeKarigarRechargeModal() {
    const modal = document.getElementById("karigarRechargeModal");
    if (modal) modal.style.display = "none";
}

function confirmKarigarRecharge() {
    const input = document.getElementById("karigarUtrInput");
    const utr = (input ? input.value : "").trim();
    if (!/^\d{12}$/.test(utr)) {
        alert("Enter a valid 12-digit UTR / சரியான 12-டிஜிட் UPI UTR நம்பர் போடுங்க.");
        return;
    }
    if (karigarWallet.usedUtrs.includes(utr)) {
        alert("UTR already used / இந்த 12-டிஜிட் UTR நம்பர் ஏற்கனவே பயன்படுத்தியாச்சு.");
        return;
    }

    karigarWallet.walletBalance += karigarSelectedTopup;
    karigarWallet.usedUtrs.push(utr);
    if (input) input.value = "";
    saveKarigarWalletState();
    closeKarigarRechargeModal();
    alert(`₹${karigarSelectedTopup.toLocaleString("en-IN")} added to Commission Wallet / வாலட்ல சேர்த்தாச்சு!`);
}


/* ================= BUYER GPAY + COD OTP + DELIVERY QR UNLOCK ================= */

function getOrderTotalAmount() {
    const priceStr = document.getElementById("orderProductPrice")?.value || "0";
    const qty = Math.max(1, Number(document.getElementById("orderQuantity")?.value) || 1);
    const unitPrice = Number(String(priceStr).replace(/[^\d.]/g, "")) || 0;
    return unitPrice * qty;
}

function renderBuyerPaymentUI() {
    const formEl = document.querySelector("#orderModal .auth-form");
    if (!formEl) return;

    let payBox = document.getElementById("buyerPaymentFlowBox");
    if (!payBox) {
        payBox = document.createElement("div");
        payBox.id = "buyerPaymentFlowBox";
        payBox.style.cssText =
            "margin-top:14px;padding:14px;border-radius:12px;" +
            "background:#f9fafb;border:1px solid #e5e7eb;text-align:left;";
        const submitBtn = formEl.querySelector("button[type='submit']");
        formEl.insertBefore(payBox, submitBtn);
    }

    const totalAmt = getOrderTotalAmount();
    const targetUpi = sellerPayoutUpi || KARIGAR_UPI_ID;
    const upiUri = `upi://pay?pa=${encodeURIComponent(targetUpi)}&pn=${encodeURIComponent("KarigarAI Seller")}&am=${totalAmt}&cu=INR&tn=${encodeURIComponent("KarigarAI Order")}`;
    const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(upiUri)}`;

    if (!activeCodDeliveryOtp) {
        activeCodDeliveryOtp = String(Math.floor(1000 + Math.random() * 9000));
    }

    payBox.innerHTML = `
        <div style="font-size:12px;font-weight:700;margin-bottom:8px;">
            Select Payment Method / பேமெண்ட் முறையைத் தேர்ந்தெடுக்கவும் (Total: ₹${totalAmt.toLocaleString("en-IN")})
        </div>

        <div style="display:flex;gap:8px;margin-bottom:12px;">
            <button
                type="button"
                onclick="setBuyerPaymentMode('gpay')"
                style="flex:1;padding:9px;border-radius:8px;font-weight:700;cursor:pointer;border:1px solid ${activeBuyerPaymentMode === "gpay" ? "#166534" : "#d1d5db"};background:${activeBuyerPaymentMode === "gpay" ? "#dcfce7" : "#fff"};color:${activeBuyerPaymentMode === "gpay" ? "#166534" : "#374151"};"
            >
                Pay via GPay
            </button>
            <button
                type="button"
                onclick="setBuyerPaymentMode('cod')"
                style="flex:1;padding:9px;border-radius:8px;font-weight:700;cursor:pointer;border:1px solid ${activeBuyerPaymentMode === "cod" ? "#92400e" : "#d1d5db"};background:${activeBuyerPaymentMode === "cod" ? "#fef3c7" : "#fff"};color:${activeBuyerPaymentMode === "cod" ? "#92400e" : "#374151"};"
            >
                Cash on Delivery (COD)
            </button>
        </div>

        ${activeBuyerPaymentMode === "gpay" ? `
            <div style="text-align:center;background:#fff;padding:12px;border-radius:10px;border:1px solid #e5e7eb;">
                <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Scan or Open GPay (₹${totalAmt.toLocaleString("en-IN")})</div>
                <img src="${qrSrc}" alt="GPay QR Code" style="width:140px;height:140px;border-radius:8px;">
                <div style="font-size:12px;margin-top:6px;">UPI ID: <strong>${targetUpi}</strong></div>
                <a
                    href="${upiUri}"
                    style="display:inline-block;margin-top:8px;padding:8px 14px;background:#1a73e8;color:#fff;border-radius:8px;text-decoration:none;font-size:12px;font-weight:700;"
                >
                    Open GPay Now
                </a>
            </div>
        ` : `
            <div style="background:#fff;padding:12px;border-radius:10px;border:1px solid #fde68a;">
                <div style="font-size:12px;color:#4b5563;">Buyer Delivery OTP (Tell this OTP to Delivery Partner):</div>
                <div style="font-size:22px;font-weight:800;letter-spacing:4px;color:#111827;margin:6px 0;">${activeCodDeliveryOtp}</div>

                <label style="display:block;font-size:12px;font-weight:700;margin-top:8px;">
                    Delivery Partner OTP Entry (To Open QR Code):
                </label>
                <div style="display:flex;gap:8px;margin-top:6px;">
                    <input
                        type="text"
                        id="deliveryPartnerOtpInput"
                        maxlength="4"
                        inputmode="numeric"
                        placeholder="Enter 4-digit OTP"
                        style="flex:1;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;font-weight:700;letter-spacing:2px;"
                    >
                    <button
                        type="button"
                        onclick="verifyCodDeliveryOtpAndOpenQr()"
                        style="padding:8px 12px;border:none;border-radius:8px;background:#166534;color:#fff;font-weight:700;font-size:12px;cursor:pointer;white-space:nowrap;"
                    >
                        Unlock QR
                    </button>
                </div>

                ${isCodQrUnlockedByOtp ? `
                    <div style="margin-top:12px;padding-top:12px;border-top:1px dashed #d1d5db;text-align:center;">
                        <div style="font-size:12px;font-weight:700;color:#166534;margin-bottom:6px;">
                            OTP Verified — QR Code Unlocked! Buyer can scan &amp; pay ₹${totalAmt.toLocaleString("en-IN")}
                        </div>
                        <img src="${qrSrc}" alt="COD Payment QR" style="width:140px;height:140px;border-radius:8px;">
                        <div style="font-size:12px;margin-top:6px;">UPI ID: <strong>${targetUpi}</strong></div>
                    </div>
                ` : `
                    <div style="margin-top:8px;font-size:12px;color:#b45309;">
                        OTP verify aanathukku apram thaan QR code open aagum.
                    </div>
                `}
            </div>
        `}
    `;
}

function setBuyerPaymentMode(mode) {
    activeBuyerPaymentMode = mode === "cod" ? "cod" : "gpay";
    if (activeBuyerPaymentMode === "cod") {
        activeCodDeliveryOtp = String(Math.floor(1000 + Math.random() * 9000));
        isCodQrUnlockedByOtp = false;
    }
    renderBuyerPaymentUI();
}

function verifyCodDeliveryOtpAndOpenQr() {
    const inputEl = document.getElementById("deliveryPartnerOtpInput");
    const entered = (inputEl ? inputEl.value : "").trim();
    if (!entered || entered !== activeCodDeliveryOtp) {
        alert(
            "Invalid Delivery OTP! Buyer solra 4-digit OTP-a correct-a podunga.\n" +
            "தப்பான OTP! Buyer சொல்லுற சரியான 4-டிஜிட் OTP-ஐ போடுங்க."
        );
        return;
    }
    isCodQrUnlockedByOtp = true;
    renderBuyerPaymentUI();
    alert("OTP Verified! QR Code open aagiduchu—buyer scan panni pay pannalaam.");
}


/* ================= BUYER & SELLER PRODUCT SYNC (FIRESTORE) ================= */

function detectCraftCategory(nameText) {
    const lower = (nameText || "").toLowerCase();
    if (lower.includes("bamboo") || lower.includes("cane") || lower.includes("basket") || lower.includes("tray") || lower.includes("மூங்கில்") || lower.includes("பிரம்பு")) {
        return "bamboo";
    }
    if (
        lower.includes("saree") ||
        lower.includes("silk") ||
        lower.includes("cotton") ||
        lower.includes("loom") ||
        lower.includes("shirt") ||
        lower.includes("kurta") ||
        lower.includes("cloth") ||
        lower.includes("சேலை") ||
        lower.includes("பருத்தி")
    ) {
        return "textile";
    }
    if (lower.includes("pot") || lower.includes("terracotta") || lower.includes("clay") || lower.includes("vase") || lower.includes("பானை") || lower.includes("மட்பாண்ட")) {
        return "pottery";
    }
    if (lower.includes("brass") || lower.includes("metal") || lower.includes("diya") || lower.includes("lamp") || lower.includes("பித்தளை")) {
        return "metal";
    }
    return "textile";
}

async function deleteCustomProduct(productId) {
    customSellerProducts = customSellerProducts.filter(item => item.id !== productId);
    saveProductsToStorage();
    renderCustomProductsToBuyerGrid();
    ensureSellerPublishedProductsBox();

    const db = getFirestoreDb();
    if (db) {
        try {
            await db.collection(FIRESTORE_PRODUCTS_COLLECTION).doc(productId).delete();
        } catch (err) {
            console.error("Firestore delete error:", err);
        }
    }
}

function renderCustomProductsToBuyerGrid() {
    const grid = document.getElementById("productsGrid") || document.querySelector(".products-grid");
    const noResultsBox = document.getElementById("noSearchResultsBox");
    if (!grid) return;

    grid.innerHTML = "";

    const isSeller = currentUser && currentUser.role === "seller";

    if (!customSellerProducts || customSellerProducts.length === 0) {
        if (noResultsBox) {
            noResultsBox.classList.add("hidden");
            noResultsBox.style.display = "none";
        }
        grid.innerHTML = `
            <p style="grid-column: 1 / -1; text-align: center; padding: 32px; color: #6b7280;">
                ${isSeller
                    ? "No products uploaded yet. Add your product details, set stock & price, and click Publish Product."
                    : "No products available yet. Please check back once the seller publishes a product."}
            </p>
        `;
        return;
    }

    customSellerProducts.forEach(prod => {
        const card = document.createElement("div");
        card.className = "product-card custom-seller-product";
        card.setAttribute("data-category", prod.category || "textile");
        card.setAttribute("data-name", prod.name);

        const imgStyle = prod.image
            ? `style="background-image: url('${prod.image}'); background-size: cover; background-position: center;"`
            : "";

        const safeName = String(prod.name || "Craft Item").replace(/'/g, "\\'");
        const formattedPrice = "₹" + Number(prod.price || 1250).toLocaleString("en-IN");
        const stockCount = Math.max(0, Number(prod.stock ?? 0));
        const stockLabel = stockCount > 0 ? `In Stock: ${stockCount} pcs` : "Out of Stock";

        card.innerHTML = `
            <div class="product-image ${prod.category || "textile"}" ${imgStyle}>
                <span>HANDCRAFT</span>
                <span class="stock-badge buyer-only ${isSeller ? "hidden" : ""}">${stockLabel}</span>
            </div>
            <div class="product-info">
                <h3>${prod.name}</h3>
                <p>${prod.subtitle || "Handcrafted · Verified Artisan"}</p>
                <div class="product-bottom">
                    <strong>${formattedPrice}</strong>
                    <span class="status seller-only ${!isSeller ? "hidden" : ""}">● ${stockCount > 0 ? `${stockCount} in stock` : "Out of stock"}</span>
                    <button type="button" class="seller-only ${!isSeller ? "hidden" : ""}" onclick="deleteCustomProduct('${prod.id}')" style="margin-left: 8px; cursor: pointer;">
                        Remove
                    </button>
                    <button class="buy-btn buyer-only ${isSeller ? "hidden" : ""}" ${stockCount <= 0 ? "disabled" : ""} onclick="orderProduct('${safeName}', '${formattedPrice}')">
                        ${stockCount > 0 ? "Order Now 🛍" : "Sold Out"}
                    </button>
                </div>
            </div>
        `;

        grid.appendChild(card);
    });

    filterBuyerProducts();
}

async function publishSellerProduct() {
    const nameElem = document.getElementById("productName");
    const descElem = document.getElementById("productDescription");
    const priceElem = document.getElementById("recommendedPrice");
    const stockElem = document.getElementById("sellerStockInput");

    const rawName = (nameElem && nameElem.value.trim()) || "Handcrafted Artisan Craft";
    const rawDesc = (descElem && descElem.value.trim()) || "Handmade · Eco-friendly · Artisan Made";
    const priceText = (priceElem && priceElem.innerText) || "₹1,250";
    const numericPrice = Number(priceText.replace(/[^\d]/g, "")) || 1250;
    const userStock = Math.max(0, Number(stockElem && stockElem.value) || 1);
    const category = detectCraftCategory(rawName + " " + rawDesc);
    const cloudSafeImage = sanitizeImageForFirestore(currentProcessedImage);
    const nowTs = Date.now();

    const newProduct = {
        id: "prod_" + nowTs,
        name: rawName,
        subtitle: rawDesc.slice(0, 65),
        price: numericPrice,
        category: category,
        stock: userStock,
        image: cloudSafeImage,
        createdAt: nowTs
    };

    customSellerProducts.unshift(newProduct);
    saveProductsToStorage();

    activeCategoryFilter = "all";
    document.querySelectorAll(".category-pills .pill").forEach((p, idx) => {
        if (idx === 0) p.classList.add("active");
        else p.classList.remove("active");
    });

    ensureSellerPublishedProductsBox();
    renderCustomProductsToBuyerGrid();
    filterBuyerProducts();

    const db = getFirestoreDb();
    if (db) {
        try {
            await db.collection(FIRESTORE_PRODUCTS_COLLECTION).doc(newProduct.id).set({
                id: newProduct.id,
                name: newProduct.name,
                subtitle: newProduct.subtitle,
                price: newProduct.price,
                category: newProduct.category,
                stock: newProduct.stock,
                image: newProduct.image,
                sellerName: (currentUser && currentUser.name) || "Verified Artisan",
                createdAt: newProduct.createdAt
            });
            alert(
                `🎉 Product Published to Cloud! / ப்ராடக்ட் பப்ளிஷ் ஆயிடுச்சு!\n\n` +
                `"${newProduct.name}" (₹${newProduct.price.toLocaleString("en-IN")} · Stock: ${newProduct.stock} pcs) ` +
                `is now live across all browsers & Incognito windows!`
            );
        } catch (err) {
            console.error("Firestore publish error:", err);
            alert(
                `Saved locally, but Firestore returned an error: ${err.message}\n` +
                `(Check Firestore Rules tab if permission-denied appears.)`
            );
        }
    } else {
        alert(
            `🎉 Product Published! / ப்ராடக்ட் பப்ளிஷ் ஆயிடுச்சு!\n\n` +
            `"${newProduct.name}" (₹${newProduct.price.toLocaleString("en-IN")} · Stock: ${newProduct.stock} pcs)`
        );
    }
}

function setCategoryFilter(category, buttonElement) {
    activeCategoryFilter = category;
    document.querySelectorAll(".category-pills .pill").forEach(p => p.classList.remove("active"));
    if (buttonElement) buttonElement.classList.add("active");
    filterBuyerProducts();
}

function filterBuyerProducts() {
    const grid = document.getElementById("productsGrid") || document.querySelector(".products-grid");
    const noResultsBox = document.getElementById("noSearchResultsBox");
    if (!grid) return;

    const searchInput = document.getElementById("buyerSearchInput");
    const rawSearch = (searchInput?.value || "").trim();
    const searchVal = rawSearch.toLowerCase();
    const cards = Array.from(grid.querySelectorAll(".product-card"));

    let visibleCount = 0;

    cards.forEach(card => {
        const cardCategory = (card.getAttribute("data-category") || "").toLowerCase();
        const cardName = (card.getAttribute("data-name") || "").toLowerCase();
        const cardTitle = (card.querySelector("h3")?.innerText || "").toLowerCase();
        const cardDesc = (card.querySelector("p")?.innerText || "").toLowerCase();

        const combinedText = `${cardName} ${cardTitle} ${cardDesc} ${cardCategory}`;

        const matchesCategory = activeCategoryFilter === "all" || cardCategory === activeCategoryFilter;
        const matchesSearch = !searchVal || combinedText.includes(searchVal);

        if (matchesCategory && matchesSearch) {
            card.style.setProperty("display", "flex", "important");
            visibleCount++;
        } else {
            card.style.setProperty("display", "none", "important");
        }
    });

    if (noResultsBox) {
        if (visibleCount === 0) {
            noResultsBox.innerText = rawSearch
                ? `No results found for "${rawSearch}"`
                : "No results found";
            noResultsBox.classList.remove("hidden");
            noResultsBox.style.display = "block";
        } else {
            noResultsBox.classList.add("hidden");
            noResultsBox.style.display = "none";
        }
    }
}

function orderProduct(name, price) {
    activeBuyerPaymentMode = "gpay";
    activeCodDeliveryOtp = String(Math.floor(1000 + Math.random() * 9000));
    isCodQrUnlockedByOtp = false;

    const modal = document.getElementById("orderModal");
    const nameInput = document.getElementById("orderProductName");
    const priceInput = document.getElementById("orderProductPrice");
    const qtyInput = document.getElementById("orderQuantity");
    const addrInput = document.getElementById("orderAddress");

    if (nameInput) nameInput.value = name;
    if (priceInput) priceInput.value = price;
    if (qtyInput) {
        qtyInput.value = "1";
        if (!qtyInput.dataset.qrBound) {
            qtyInput.dataset.qrBound = "1";
            qtyInput.addEventListener("input", () => renderBuyerPaymentUI());
        }
    }
    if (addrInput && currentUser && currentUser.deliveryAddress && !addrInput.value) {
        addrInput.value = currentUser.deliveryAddress;
    }

    renderBuyerPaymentUI();

    if (modal) modal.classList.remove("hidden");
}

function closeOrderModal() {
    const modal = document.getElementById("orderModal");
    if (modal) modal.classList.add("hidden");
}

async function handleOrderSubmit(event) {
    event.preventDefault();

    if (activeBuyerPaymentMode === "cod" && !isCodQrUnlockedByOtp) {
        alert(
            "Please share the OTP with the delivery partner and unlock the QR code first.\n" +
            "முதல்ல Delivery Partner-கிட்ட OTP சொல்லி QR Code-ஐ Unlock பண்ணுங்க."
        );
        return;
    }

    const name = document.getElementById("orderProductName")?.value || "Craft Item";
    const price = document.getElementById("orderProductPrice")?.value || "";
    const qty = Math.max(1, Number(document.getElementById("orderQuantity")?.value) || 1);
    const address = (document.getElementById("orderAddress")?.value || "").trim() || (currentUser && currentUser.deliveryAddress) || "";
    const buyerName = (currentUser && currentUser.name) || "Buyer";

    const totalOrderValue = getOrderTotalAmount();
    if (totalOrderValue > 0) {
        karigarWallet.pendingOrderPrice = totalOrderValue;
    }

    if (karigarWallet.completedSellerOrders >= KARIGAR_FREE_ORDERS) {
        const commissionDue = calcUncappedTwoPercent(totalOrderValue);
        if (karigarWallet.walletBalance < commissionDue) {
            alert(
                `Order #${karigarWallet.completedSellerOrders + 1} (₹${totalOrderValue.toLocaleString("en-IN")}) ` +
                `requires ₹${commissionDue.toLocaleString("en-IN")} (2% commission) / ₹${commissionDue.toLocaleString("en-IN")} (2% கமிஷன்) வேணும். மேல வலது மூலையில ரீசார்ஜ் பண்ணுங்க.`
            );
            openKarigarRechargeModal(commissionDue);
            return;
        }
        karigarWallet.walletBalance -= commissionDue;
    }

    const db = getFirestoreDb();
    const targetProd = customSellerProducts.find(p => p.name === name);
    if (targetProd) {
        if (qty > targetProd.stock) {
            alert(`Only ${targetProd.stock} pcs available in stock for "${name}".`);
            return;
        }
        const nextStock = Math.max(0, targetProd.stock - qty);
        targetProd.stock = nextStock;
        saveProductsToStorage();
        renderCustomProductsToBuyerGrid();
        ensureSellerPublishedProductsBox();

        if (db && targetProd.id) {
            db.collection(FIRESTORE_PRODUCTS_COLLECTION)
                .doc(targetProd.id)
                .update({ stock: nextStock })
                .catch(err => console.warn("Firestore stock update error:", err));
        }
    }

    karigarWallet.completedSellerOrders += 1;
    saveKarigarWalletState();

    const modeLabel = activeBuyerPaymentMode === "cod" ? "COD + QR" : "GPay";
    if (db) {
        const orderId = "order_" + Date.now();
        db.collection("orders")
            .doc(orderId)
            .set({
                id: orderId,
                productName: name,
                unitPrice: price,
                quantity: qty,
                totalAmount: totalOrderValue,
                paymentMode: modeLabel,
                buyerName,
                address,
                createdAt: Date.now()
            })
            .catch(() => {});
    }

    addSellerNotification(
        `New Order (${modeLabel}): ${name} (${qty} pcs)`,
        `Ordered by ${buyerName} at ${price} each · Ship to: ${address}`
    );

    closeOrderModal();

    alert(
        `🎉 Order Placed Successfully! / ஆர்டர் வெற்றிகரமாக முடிஞ்சிருச்சு!\n\n` +
        `Item: ${name} (Qty: ${qty})\n` +
        `Mode: ${modeLabel}\n` +
        `Shipping to: ${address}`
    );
}


/* ================= WORKSPACE SHOW/HIDE (SELLER) ================= */

function hideAllWorkspaces() {
    document
        .querySelectorAll(".workspace")
        .forEach(section => {
            section.classList.add("hidden");
        });
}

function openWorkspace(id) {
    if (!currentUser || currentUser.role !== "seller") {
        alert("Account locked to Buyer Mode / உங்க அக்கவுண்ட் Buyer Mode-ல லாக் ஆயிருக்கு. Seller AI tools திறக்க முடியாது.");
        return;
    }

    hideAllWorkspaces();

    const section = document.getElementById(id);
    if (section) {
        section.classList.remove("hidden");
        setTimeout(() => {
            section.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }, 100);
    }
}

function closeWorkspace() {
    hideAllWorkspaces();
}


/* ================= QUICK ACTIONS ================= */

function openStudio() {
    openWorkspace("studio");
}

function openCatalog() {
    openWorkspace("catalog");
}

function openPricing() {
    openWorkspace("pricing");
}

function openBulkOrders() {
    renderSellerBulkOrders();
    openWorkspace("bulkWorkspace");
}

function openMarket() {
    openWorkspace("market");
}


/* ================= IMAGE PREVIEW ================= */

function previewImage(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        const preview = document.getElementById("preview");
        const message = document.getElementById("uploadMessage");

        originalPreviewSrc = e.target.result;
        currentProcessedImage = originalPreviewSrc;

        preview.src = e.target.result;
        preview.classList.remove("hidden");
        message.classList.add("hidden");
    };

    reader.readAsDataURL(file);
}


/* ================= REAL CLIENT-SIDE AI IMAGE PROCESSING ================= */

function loadImageElement(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = (err) => reject(new Error("Image load error: " + err));
        img.src = src;
    });
}

function applyBackgroundRemoval(imageElement) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    const w = imageElement.naturalWidth || imageElement.width || 600;
    const h = imageElement.naturalHeight || imageElement.height || 600;

    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(imageElement, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    let sampleR = 0, sampleG = 0, sampleB = 0, count = 0;
    const stepX = Math.max(1, Math.floor(w / 30));
    const stepY = Math.max(1, Math.floor(h / 30));

    for (let x = 0; x < w; x += stepX) {
        let idx = (0 * w + x) * 4;
        sampleR += data[idx]; sampleG += data[idx+1]; sampleB += data[idx+2]; count++;
        idx = ((h - 1) * w + x) * 4;
        sampleR += data[idx]; sampleG += data[idx+1]; sampleB += data[idx+2]; count++;
    }

    for (let y = 0; y < h; y += stepY) {
        let idx = (y * w + 0) * 4;
        sampleR += data[idx]; sampleG += data[idx+1]; sampleB += data[idx+2]; count++;
        idx = (y * w + (w - 1)) * 4;
        sampleR += data[idx]; sampleG += data[idx+1]; sampleB += data[idx+2]; count++;
    }

    const bgR = sampleR / count;
    const bgG = sampleG / count;
    const bgB = sampleB / count;

    const strictThreshold = 30;
    const featherThreshold = 60;

    for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i+1];
        const b = data[i+2];

        const dist = Math.sqrt(
            Math.pow(r - bgR, 2) +
            Math.pow(g - bgG, 2) +
            Math.pow(b - bgB, 2)
        );

        if (dist < strictThreshold) {
            data[i+3] = 0;
        } else if (dist < featherThreshold) {
            const alphaFactor = (dist - strictThreshold) / (featherThreshold - strictThreshold);
            data[i+3] = Math.round(data[i+3] * alphaFactor);
        }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas.toDataURL("image/png");
}

function applyLightingCorrection(imageElement) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    const w = imageElement.naturalWidth || imageElement.width || 600;
    const h = imageElement.naturalHeight || imageElement.height || 600;

    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(imageElement, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    let minR = 255, minG = 255, minB = 255;
    let maxR = 0, maxG = 0, maxB = 0;

    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 20) {
            if (data[i] < minR) minR = data[i];
            if (data[i] > maxR) maxR = data[i];
            if (data[i + 1] < minG) minG = data[i + 1];
            if (data[i + 1] > maxG) maxG = data[i + 1];
            if (data[i + 2] < minB) minB = data[i + 2];
            if (data[i + 2] > maxB) maxB = data[i + 2];
        }
    }

    const rangeR = Math.max(1, maxR - minR);
    const rangeG = Math.max(1, maxG - minG);
    const rangeB = Math.max(1, maxB - minB);

    const contrastFactor = 1.16;
    const brightnessOffset = 14;
    const vibranceFactor = 1.15;

    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;

        let r = ((data[i] - minR) / rangeR) * 255;
        let g = ((data[i + 1] - minG) / rangeG) * 255;
        let b = ((data[i + 2] - minB) / rangeB) * 255;

        r = (r - 128) * contrastFactor + 128 + brightnessOffset;
        g = (g - 128) * contrastFactor + 128 + brightnessOffset;
        b = (b - 128) * contrastFactor + 128 + brightnessOffset;

        const avg = (r + g + b) / 3;
        const maxChan = Math.max(r, g, b);
        const satAmt = ((maxChan - avg) / 255) * vibranceFactor;
        r += (r - avg) * satAmt;
        g += (g - avg) * satAmt;
        b += (b - avg) * satAmt;

        data[i] = Math.min(255, Math.max(0, Math.round(r)));
        data[i + 1] = Math.min(255, Math.max(0, Math.round(g)));
        data[i + 2] = Math.min(255, Math.max(0, Math.round(b)));
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas.toDataURL("image/png");
}

function applyEcommerceFormat(imageElement) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const targetSize = 1000;

    canvas.width = targetSize;
    canvas.height = targetSize;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetSize, targetSize);

    const origW = imageElement.naturalWidth || imageElement.width || 600;
    const origH = imageElement.naturalHeight || imageElement.height || 600;

    const maxContentSize = targetSize * 0.84;
    const scale = Math.min(maxContentSize / origW, maxContentSize / origH);

    const drawW = origW * scale;
    const drawH = origH * scale;
    const drawX = (targetSize - drawW) / 2;
    const drawY = (targetSize - drawH) / 2;

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.08)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 12;
    ctx.drawImage(imageElement, drawX, drawY, drawW, drawH);
    ctx.restore();

    return canvas.toDataURL("image/png");
}

async function enhanceImage() {
    const preview = document.getElementById("preview");

    if (!preview || preview.classList.contains("hidden") || !preview.src) {
        alert("Please upload a product image first.");
        return;
    }

    const button = document.querySelector("#studio .primary-btn");
    if (button) {
        button.innerText = "✦ AI Enhancing...";
        button.disabled = true;
    }

    const bgToggle = document.getElementById("bgRemovalToggle") || document.querySelectorAll("#studio .switch input")[0];
    const lightToggle = document.getElementById("lightingToggle") || document.querySelectorAll("#studio .switch input")[1];
    const ecomToggle = document.getElementById("ecommerceToggle") || document.querySelectorAll("#studio .switch input")[2];

    const doBgRemoval = bgToggle ? bgToggle.checked : true;
    const doLighting = lightToggle ? lightToggle.checked : true;
    const doEcommerce = ecomToggle ? ecomToggle.checked : true;

    try {
        let workingSrc = originalPreviewSrc || preview.src;
        if (doBgRemoval) {
            const img1 = await loadImageElement(workingSrc);
            workingSrc = applyBackgroundRemoval(img1);
        }
        if (doLighting) {
            const img2 = await loadImageElement(workingSrc);
            workingSrc = applyLightingCorrection(img2);
        }
        if (doEcommerce) {
            const img3 = await loadImageElement(workingSrc);
            workingSrc = applyEcommerceFormat(img3);
        }
        currentProcessedImage = workingSrc;
        preview.src = workingSrc;
    } catch (err) {
        console.error("Enhance error:", err);
        alert("Could not enhance image. Please try another photo.");
    } finally {
        if (button) {
            button.innerText = "✦ Enhance with AI";
            button.disabled = false;
        }
    }
}

async function translateTextClientSide(text, targetLang, sourceLang = "auto") {
    if (!text) return "";
    try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
        const res = await fetch(url);
        const data = await res.json();
        if (Array.isArray(data) && Array.isArray(data[0])) {
            return data[0].map(part => part[0]).join("");
        }
    } catch (e) {}
    return text;
}

function startVoice() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        alert("Voice input is not supported in this browser.");
        return;
    }

    const recognition = new SpeechRecognition();
    const inputLangElem = document.getElementById("inputLanguage");
    const selectedInputLang = inputLangElem ? inputLangElem.value : "ta-IN";

    recognition.lang = selectedInputLang;
    recognition.interimResults = false;
    recognition.continuous = false;

    const button = document.querySelector(".mic-btn");
    const translatingIndicator = document.getElementById("voiceTranslatingState");

    if (button) button.innerText = "●";

    recognition.start();

    recognition.onresult = async function(event) {
        const transcript = event.results[0][0].transcript;

        const descEl = document.getElementById("productDescription");
        if (descEl) descEl.value = transcript;
        if (button) button.innerText = "🎙";

        if (translatingIndicator) translatingIndicator.classList.remove("hidden");

        try {
            const [enTranslation, hiTranslation] = await Promise.all([
                translateTextClientSide(transcript, "en", selectedInputLang),
                translateTextClientSide(transcript, "hi", selectedInputLang)
            ]);

            voiceTranslationData = {
                original: transcript,
                english: enTranslation || transcript,
                hindi: hiTranslation || transcript
            };
        } catch (e) {
            console.warn("Voice translation pipeline note:", e);
        } finally {
            if (translatingIndicator) translatingIndicator.classList.add("hidden");
        }
    };

    recognition.onerror = function() {
        if (button) button.innerText = "🎙";
        if (translatingIndicator) translatingIndicator.classList.add("hidden");
        alert("Voice input could not be detected. Please try again.");
    };

    recognition.onend = function() {
        if (button) button.innerText = "🎙";
    };
}


/* ================= AI MULTILINGUAL CATALOGER ================= */

async function generateCatalog() {
    const nameInput = document.getElementById("productName");
    const descInput = document.getElementById("productDescription");
    const inputLangElem = document.getElementById("inputLanguage");

    const name = nameInput ? nameInput.value.trim() : "";
    const description = descInput ? descInput.value.trim() : "";
    const selectedInputLang = inputLangElem ? inputLangElem.value : "en-IN";

    if (!name) {
        alert("Please enter or describe your product.");
        return;
    }

    const result = document.getElementById("catalogResult");
    const resultName = document.getElementById("resultName");
    const english = document.getElementById("englishDescription");
    const hindi = document.getElementById("hindiDescription");
    const keywords = document.getElementById("keywordTags");

    if (resultName) resultName.innerText = name;

    let enName = name;
    let hiName = name;
    let enDesc = description;
    let hiDesc = description;

    if (voiceTranslationData && voiceTranslationData.original === description && voiceTranslationData.english) {
        enDesc = voiceTranslationData.english;
        hiDesc = voiceTranslationData.hindi;
    } else if (description || name) {
        try {
            const [tEnName, tHiName, tEnDesc, tHiDesc] = await Promise.all([
                translateTextClientSide(name, "en", selectedInputLang),
                translateTextClientSide(name, "hi", selectedInputLang),
                translateTextClientSide(description, "en", selectedInputLang),
                translateTextClientSide(description, "hi", selectedInputLang)
            ]);
            enName = tEnName || name;
            hiName = tHiName || name;
            enDesc = tEnDesc || description;
            hiDesc = tHiDesc || description;
        } catch (err) {
            console.warn("Catalog translation fallback:", err);
        }
    }

    if (english) {
        english.innerText =
            `Discover our beautifully handcrafted ${enName}, ` +
            `created by skilled Indian artisans using traditional ` +
            `craftsmanship. ${enDesc || "Each piece is carefully made with attention to detail, making it unique and authentic."} ` +
            `Perfect for customers who value traditional craftsmanship, ` +
            `quality and sustainable handmade products.`;
    }

    if (hindi) {
        hindi.innerText =
            `यह सुंदर हस्तनिर्मित ${hiName} ` +
            `कुशल भारतीय कारीगरों द्वारा पारंपरिक शिल्प कौशल से बनाया गया है। ` +
            `${hiDesc || "हर उत्पाद को विशेष ध्यान और मेहनत से तैयार किया गया है।"} ` +
            `यह उन ग्राहकों के लिए एक शानदार विकल्प है जो पारंपरिक कला और हस्तनिर्मित उत्पादों को पसंद करते हैं।`;
    }

    if (keywords) {
        keywords.innerHTML = "";

        const baseKeywords = ["Handmade", "Indian Craft", "Traditional", "Artisan Made", "Eco Friendly", "Handcrafted", "Made in India"];
        const lowerName = name.toLowerCase();

        if (lowerName.includes("bamboo") || lowerName.includes("basket") || lowerName.includes("बांस") || lowerName.includes("கூடை")) {
            baseKeywords.unshift("Bamboo Craft", "Natural Fiber");
        } else if (lowerName.includes("saree") || lowerName.includes("silk") || lowerName.includes("cotton") || lowerName.includes("साड़ी") || lowerName.includes("சேலை")) {
            baseKeywords.unshift("Handloom Saree", "Traditional Weaving");
        } else if (lowerName.includes("pot") || lowerName.includes("terracotta") || lowerName.includes("clay") || lowerName.includes("मिट्टी") || lowerName.includes("பானை")) {
            baseKeywords.unshift("Terracotta Art", "Clay Pottery");
        }

        baseKeywords.forEach(keyword => {
            const tag = document.createElement("span");
            tag.innerText = keyword;
            keywords.appendChild(tag);
        });
    }

    if (result) {
        result.classList.remove("hidden");
        result.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }
}


/* ================= DYNAMIC PRICING ================= */

function calculatePrice() {
    const material = Number(document.getElementById("materialCost").value) || 0;
    const labour = Number(document.getElementById("labourCost").value) || 0;
    const other = Number(document.getElementById("otherCost").value) || 0;

    const totalCost = material + labour + other;
    const marketMultiplier = 1.35;
    const recommended = Math.round(totalCost * marketMultiplier);

    document.getElementById("recommendedPrice").innerText = "₹" + recommended.toLocaleString("en-IN");

    const range = document.querySelectorAll(".price-range strong");
    const low = Math.round(recommended * 0.85);
    const high = Math.round(recommended * 1.17);

    if (range.length >= 3) {
        range[0].innerText = "₹" + low.toLocaleString("en-IN");
        range[1].innerText = "₹" + recommended.toLocaleString("en-IN");
        range[2].innerText = "₹" + high.toLocaleString("en-IN");
    }

    alert(
        "AI Market Analysis Complete!\n\n" +
        "Production Cost: ₹" + totalCost.toLocaleString("en-IN") +
        "\nRecommended Price: ₹" + recommended.toLocaleString("en-IN")
    );
}


/* ================= FULL-PAGE UI TRANSLATION ================= */

function collectTranslatableTextNodes() {
    const containers = [
        document.querySelector("header"),
        document.querySelector("main"),
        document.querySelector("footer"),
        document.getElementById("authModal"),
        document.getElementById("orderModal"),
        document.getElementById("bulkOrderModal")
    ].filter(Boolean);

    const nodes = [];

    function walk(elem) {
        if (!elem) return;

        const tagName = elem.tagName ? elem.tagName.toLowerCase() : "";
        if (["script", "style", "textarea", "input", "select", "svg", "canvas"].includes(tagName)) {
            return;
        }

        for (let child = elem.firstChild; child; child = child.nextSibling) {
            if (child.nodeType === Node.TEXT_NODE) {
                const text = child.nodeValue.trim();
                const isNumericOrSymbol = /^[\d\s₹.,★%+\-×/()·–—✦♢↗🏪🛒🏛🌎🎙📷✎◉⇄🛍🔍🎋🧵🏺🪔📦🔔]+$/.test(text);
                if (text.length > 1 && !isNumericOrSymbol) {
                    nodes.push(child);
                    if (!originalDomTexts.has(child)) {
                        originalDomTexts.set(child, child.nodeValue);
                    }
                }
            } else if (child.nodeType === Node.ELEMENT_NODE) {
                walk(child);
            }
        }
    }

    containers.forEach(container => walk(container));
    return nodes;
}

async function translateFullPage(targetLang) {
    if (domTextNodes.length === 0) {
        domTextNodes = collectTranslatableTextNodes();
    }

    if (targetLang === "en") {
        domTextNodes.forEach(node => {
            if (originalDomTexts.has(node)) {
                node.nodeValue = originalDomTexts.get(node);
            }
        });
        return;
    }

    const targetDict = i18nCache[targetLang] || {};

    for (const node of domTextNodes) {
        const origRaw = originalDomTexts.get(node) || node.nodeValue;
        const origTrimmed = origRaw.trim();

        if (targetDict[origTrimmed]) {
            const leading = origRaw.match(/^\s*/)[0];
            const trailing = origRaw.match(/\s*$/)[0];
            node.nodeValue = leading + targetDict[origTrimmed] + trailing;
        } else {
            translateTextClientSide(origTrimmed, targetLang, "en").then(translated => {
                if (translated && translated !== origTrimmed) {
                    const leading = origRaw.match(/^\s*/)[0];
                    const trailing = origRaw.match(/\s*$/)[0];
                    node.nodeValue = leading + translated + trailing;
                }
            });
        }
    }
}

const languageSelectElem = document.getElementById("languageSelect");
if (languageSelectElem) {
    languageSelectElem.addEventListener("change", async function() {
        const language = this.value;

        try {
            await translateFullPage(language);
        } catch (err) {
            if (language === "ta") {
                alert("தமிழ் மொழி ஆதரவு தேர்ந்தெடுக்கப்பட்டது.");
            } else if (language === "hi") {
                alert("हिन्दी भाषा समर्थन चुना गया है।");
            }
        }
    });
}


/* ================= INITIALIZATION & EVENT LISTENERS ================= */

document.addEventListener("DOMContentLoaded", async () => {
    readProductsFromStorage();
    ensureBuyerAddressFieldInModal();
    ensureSellerPayoutQrSection();
    startRealtimeFirestoreProductsSync();

    if (typeof firebase !== "undefined" && firebase.apps.length) {
        try {
            const redirectResult = await firebase.auth().getRedirectResult();
            if (redirectResult && redirectResult.user) {
                openAuthModal();
                await handleGoogleAuthUser(redirectResult.user);
            }
        } catch (err) {
            console.warn("Redirect auth check:", err);
        }
    }

    updateUIRole();
    renderCustomProductsToBuyerGrid();
    renderSellerBulkOrders();
    renderSellerNotifications();
    renderKarigarTopRightBox();

    const searchInput = document.getElementById("buyerSearchInput");
    if (searchInput) {
        searchInput.addEventListener("keydown", function(event) {
            if (event.key === "Enter") {
                event.preventDefault();
                filterBuyerProducts();
            }
        });
    }
});

// Close modals when clicking outside (except login modal until login + OTP approved)
window.addEventListener("click", function(event) {
    const authModal = document.getElementById("authModal");
    const orderModal = document.getElementById("orderModal");
    const bulkOrderModal = document.getElementById("bulkOrderModal");
    const rechargeModal = document.getElementById("karigarRechargeModal");
    if (event.target === authModal) closeAuthModal();
    if (event.target === orderModal) closeOrderModal();
    if (event.target === bulkOrderModal) closeBulkOrderModal();
    if (event.target === rechargeModal) closeKarigarRechargeModal();
});
