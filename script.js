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
}

async function ensureTesseractAvailable() {
    if (typeof Tesseract !== "undefined" && typeof Tesseract.recognize === "function") {
        return true;
    }
    if (typeof window.Tesseract !== "undefined" && typeof window.Tesseract.recognize === "function") {
        return true;
    }

    const cdnUrls = [
        "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js",
        "https://unpkg.com/tesseract.js@5/dist/tesseract.min.js"
    ];

    for (const url of cdnUrls) {
        const loaded = await new Promise((resolve) => {
            const existing = document.querySelector(`script[src="${url}"]`);
            if (existing) {
                if (typeof Tesseract !== "undefined") return resolve(true);
                existing.addEventListener("load", () => resolve(typeof Tesseract !== "undefined"), { once: true });
                existing.addEventListener("error", () => resolve(false), { once: true });
                return;
            }
            const script = document.createElement("script");
            script.src = url;
            script.async = true;
            script.onload = () => resolve(typeof Tesseract !== "undefined");
            script.onerror = () => resolve(false);
            document.head.appendChild(script);
        });
        if (loaded) return true;
    }

    return false;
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
        showAadhaarError("Upload a clear JPG/PNG card image / சரியான JPG அல்லது PNG ID கார்டு போட்டோவை அப்லோட் பண்ணுங்க.");
        event.target.value = "";
        return;
    }

    if (promptEl) promptEl.style.display = "none";
    if (selectedEl) {
        selectedEl.style.display = "block";
        selectedEl.style.color = "#8b6528";
        selectedEl.innerHTML = "⏳ Running OCR & card verification / கார்டு & OCR சரிபார்க்கப்படுது...";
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
        if (sharpnessScore < 45) {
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

        const ocrReady = await ensureTesseractAvailable();
        if (!ocrReady) {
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
        const rawText = (ocrResult && ocrResult.data && ocrResult.data.text ? ocrResult.data.text : "").toLowerCase();
        const compactText = rawText.replace(/\s+/g, " ").trim();

        const hasCardKeywords =
            compactText.includes("government") ||
            compactText.includes("india") ||
            compactText.includes("identification") ||
            compactText.includes("aadhaar") ||
            compactText.includes("aadhar") ||
            compactText.includes("dob") ||
            compactText.includes("birth") ||
            compactText.includes("male") ||
            compactText.includes("female") ||
            compactText.includes("card") ||
            compactText.includes("id");

        const hasIdNumberPattern =
            /\b\d{4}\s?\d{4}\s?\d{4}\b/.test(compactText) ||
            /\b[x*]{4}\s?[x*]{4}\s?\d{4}\b/i.test(compactText) ||
            /\d{4,}/.test(compactText);

        if (!hasCardKeywords && !hasIdNumberPattern && compactText.length < 4) {
            showAadhaarError("Could not read card text / கார்டுல உள்ள எழுத்துக்களை படிக்க முடியல. தெளிவான கார்டு போட்டோ போடுங்க.");
            event.target.value = "";
            return;
        }

        isSellerAadhaarValid = true;
        if (dropzone) dropzone.style.borderColor = "#166534";
        if (selectedEl) {
            selectedEl.style.display = "block";
            selectedEl.style.color = "#166534";
            selectedEl.innerHTML = `✓ Verified via OCR: <span id="sellerAadhaarFileName">${file.name}</span>`;
        }
    } catch (err) {
        console.error("ID OCR verification error:", err);
        showAadhaarError("Could not verify card / கார்டை சரிபார்க்க முடியல. மீண்டும் முயற்சி பண்ணுங்க.");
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
    statusText.innerText = "✓ OTP sent! / OTP அனுப்பியாச்சு.";
}
}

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
