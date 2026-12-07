/* ===================================================================
   KARIGARAI PROTOTYPE — 100% PURE HTML/CSS/JAVASCRIPT IMPLEMENTATION
   Role-Based Views (Buyer: Products Only | Seller: AI Tools & Studio)
   Smart India Hackathon Demo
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

// Google Apps Script Web App URL for 6-Digit Email OTP (New Deployment)
const GOOGLE_OTP_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxPTmVFLmHt3gDOkSfT37CN3H9pXsrHmRObuBy-NcdSehFOVL__rR7g4NIib8__UBnA/exec";

let generatedEmailOtp = null;
let otpExpiryTime = 0;
let isEmailOtpVerified = false;
let lastOtpEmail = "";
let isSellerAadhaarValid = false;

let verifiedEmailsList = [];
try {
    const savedEmails = localStorage.getItem("karigar_verified_emails");
    if (savedEmails) verifiedEmailsList = JSON.parse(savedEmails);
} catch (e) {}

function isEmailAlreadyVerified(email) {
    if (!email) return false;
    return verifiedEmailsList.includes(email.trim().toLowerCase());
}

function markEmailAsVerified(email) {
    if (!email) return;
    const clean = email.trim().toLowerCase();
    if (!verifiedEmailsList.includes(clean)) {
        verifiedEmailsList.push(clean);
        try {
            localStorage.setItem("karigar_verified_emails", JSON.stringify(verifiedEmailsList));
        } catch (e) {}
    }
}

// Global User State (null until user logs in)
let currentUser = null;

let customSellerProducts = [];
let activeCategoryFilter = "all";
let originalPreviewSrc = null;
let currentProcessedImage = null;
let voiceTranslationData = { original: "", english: "", hindi: "" };
let domTextNodes = [];
let originalDomTexts = new Map();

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
        "Market Link": "मार्केट लिंक",
        "Connect your products with buyers, retailers and larger markets.": "अपने उत्पादों को खरीदारों, खुदरा विक्रेताओं और बड़े बाजारों से जोड़ें।",
        "B2B · Buyers · Government": "B2B · खरीदार · सरकार",
        "YOUR INVENTORY": "आपकी सूची",
        "My Products": "मेरे उत्पाद",
        "AUTHENTIC CATALOG": "प्रामाणिक कैटलॉग",
        "Available Handmade Crafts": "उपलब्ध हस्तनिर्मित शिल्प",
        "View All →": "सभी देखें →",
        "Traditional Bamboo Basket": "पारंपरिक बांस की टोकरी",
        "Handcrafted · Eco-friendly": "हस्तनिर्मित · पर्यावरण-अनुकूल",
        "Handwoven Cotton Saree": "हथकरघा सूती साड़ी",
        "Traditional · Handwoven": "पारंपरिक · हथकरघा",
        "Terracotta Pot": "टेराकोटा मिट्टी का बर्तन",
        "Handmade · Traditional": "हस्तनिर्मित · पारंपरिक",
        "Handcrafted Brass Diya Lamp": "हस्तनिर्मित पीतल का दीया",
        "Jaipur Blue Pottery Vase": "जयपुर ब्लू पॉटरी फूलदान",
        "Cane Handcrafted Fruit Tray": "बेंत की हस्तनिर्मित फ्रूट ट्रे",
        "Order Now 🛍": "अभी ऑर्डर करें 🛍",
        "All Crafts": "सभी शिल्प",
        "STEP 01": "चरण 01",
        "Make your product photo ready for online selling.": "अपनी उत्पाद फ़ोटो को ऑनलाइन बिक्री के लिए तैयार करें।",
        "Upload Product Photo": "उत्पाद फ़ोटो अपलोड करें",
        "Take a photo or choose one from your device": "एक फ़ोटो लें या अपने डिवाइस से चुनें",
        "Choose Photo": "फ़ोटो चुनें",
        "AI Enhancement": "AI संवर्धन",
        "Background Removal": "पृष्ठभूमि हटाना",
        "Remove unwanted surroundings": "अवांछित परिवेश हटाएं",
        "Lighting Correction": "प्रकाश सुधार",
        "Improve brightness and clarity": "चमक और स्पष्टता में सुधार करें",
        "E-commerce Format": "ई-कॉमर्स प्रारूप",
        "Optimize image dimensions": "छवि आयामों को अनुकूलित करें",
        "Enhance with AI": "AI के साथ संवर्धित करें",
        "STEP 02": "चरण 02",
        "Multilingual Auto-Cataloger": "बहुभाषी ऑटो-कैटलॉगर",
        "Tell us about your product. AI will create the listing.": "हमें अपने उत्पाद के बारे में बताएं। AI लिस्टिंग तैयार करेगा।",
        "Product Name": "उत्पाद का नाम",
        "Describe your product": "अपने उत्पाद का वर्णन करें",
        "Input Language": "इनपुट भाषा",
        "Generate AI Catalog": "AI कैटलॉग बनाएं",
        "AI GENERATED": "AI द्वारा जनरेट",
        "ENGLISH": "अंग्रेज़ी",
        "हिन्दी": "हिन्दी",
        "SEO KEYWORDS": "SEO कीवर्ड",
        "STEP 03": "चरण 03",
        "Dynamic Pricing Assistant": "गतिशील मूल्य सहायक",
        "Get a competitive price recommendation.": "प्रतिस्पर्धी मूल्य अनुशंसा प्राप्त करें।",
        "Raw Material Cost": "कच्चे माल की लागत",
        "Crafting / Labour Cost": "शिल्प / श्रम लागत",
        "Other Costs": "अन्य लागत",
        "Analyze Market Price": "बाजार मूल्य का विश्लेषण करें",
        "AI RECOMMENDED PRICE": "AI अनुशंसित मूल्य",
        "Based on estimated market demand, production costs and competitive pricing.": "अनुमानित बाजार मांग, उत्पादन लागत और प्रतिस्पर्धी मूल्य निर्धारण पर आधारित।",
        "AI Confidence": "AI विश्वसनीयता",
        "STEP 04": "चरण 04",
        "Market Linkage": "बाजार जुड़ाव",
        "Discover potential markets for your products.": "अपने उत्पादों के लिए संभावित बाजारों की खोज करें।",
        "AI MARKET MATCH": "AI बाजार मिलान",
        "We found 24 potential buyers for your products.": "हमें आपके उत्पादों के लिए 24 संभावित खरीदार मिले हैं।",
        "B2B DIRECT SOURCING": "B2B प्रत्यक्ष स्रोत",
        "Verified Artisan Clusters": "सत्यापित कारीगर क्लस्टर",
        "Request Custom Bulk Quote →": "अनुकूलित थोक मूल्य का अनुरोध करें →",
        "Contact Cooperative & Order": "कारीगर सहकारी समिति से संपर्क करें",
        "OUR IMPACT": "हमारा प्रभाव",
        "From local craftsmanship to global opportunity.": "स्थानीय शिल्प कौशल से वैश्विक अवसर तक।",
        "KarigarAI reduces the digital barrier for marginalized artisans and helps them access continuous, year-round markets.": "कारीगरAI कारीगरों के लिए डिजिटल बाधा को कम करता है और उन्हें वर्ष भर निरंतर बाजारों तक पहुंचने में मदद करता है।",
        "Days of Market Access": "बाजार पहुंच के दिन",
        "Digital Reach Potential": "डिजिटल पहुंच क्षमता",
        "AI Business Assistance": "AI व्यापार सहायता",
        "AI-driven market linkage for artisans.": "कारीगरों के लिए AI-संचालित बाजार जुड़ाव।",
        "Built for Smart India Hackathon": "स्मार्ट इंडिया हैकथॉन के लिए निर्मित"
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
        "Market Link": "சந்தை இணைப்பு",
        "Connect your products with buyers, retailers and larger markets.": "உங்கள் தயாரிப்புகளை வாங்குபவர்கள், சில்லறை விற்பனையாளர்கள் மற்றும் பெரிய சந்தைகளுடன் இணைக்கவும்.",
        "B2B · Buyers · Government": "B2B · வாங்குபவர்கள் · அரசு",
        "YOUR INVENTORY": "உங்கள் இருப்பு",
        "My Products": "என் தயாரிப்புகள்",
        "AUTHENTIC CATALOG": "உண்மையான பட்டியல்",
        "Available Handmade Crafts": "கிடைக்கும் கைவினை பொருட்கள்",
        "View All →": "அனைத்தையும் காண்க →",
        "Traditional Bamboo Basket": "பாரம்பரிய மூங்கில் கூடை",
        "Handcrafted · Eco-friendly": "கைவினை · சூழல் நட்பு",
        "Handwoven Cotton Saree": "கைத்தறி பருத்தி சேலை",
        "Traditional · Handwoven": "பாரம்பரிய · கைத்தறி",
        "Terracotta Pot": "சுடுமண் பானை",
        "Handmade · Traditional": "கைவினை · பாரம்பரியம்",
        "Handcrafted Brass Diya Lamp": "பித்தளை தீப விளக்கு",
        "Jaipur Blue Pottery Vase": "ஜெய்ப்பூர் நீல மட்பாண்ட பூந்தொட்டி",
        "Cane Handcrafted Fruit Tray": "பிரம்பு பழ தட்டு",
        "Order Now 🛍": "இப்போது ஆர்டர் செய்க 🛍",
        "All Crafts": "அனைத்து கைவினைகளும்",
        "STEP 01": "படி 01",
        "Make your product photo ready for online selling.": "உங்கள் தயாரிப்பு புகைப்படத்தை ஆன்லைன் விற்பனைக்கு தயார் செய்யுங்கள்.",
        "Upload Product Photo": "தயாரிப்பு புகைப்படத்தை பதிவேற்றவும்",
        "Take a photo or choose one from your device": "புகைப்படம் எடுக்கவும் அல்லது சாதனத்திலிருந்து தேர்வு செய்யவும்",
        "Choose Photo": "புகைப்படத்தை தேர்வு செய்",
        "AI Enhancement": "AI மேம்பாடு",
        "Background Removal": "பின்னணி நீக்கம்",
        "Remove unwanted surroundings": "தேவையற்ற பின்னணியை நீக்குங்கள்",
        "Lighting Correction": "வெளிச்ச திருத்தம்",
        "Improve brightness and clarity": "பிரகாசம் மற்றும் தெளிவை மேம்படுத்துங்கள்",
        "E-commerce Format": "இ-காமர்ஸ் வடிவம்",
        "Optimize image dimensions": "பட பரிமாணங்களை உகந்ததாக்குங்கள்",
        "Enhance with AI": "AI மூலம் மேம்படுத்துங்கள்",
        "STEP 02": "படி 02",
        "Multilingual Auto-Cataloger": "பன்மொழி தானியங்கி பட்டியல்",
        "Tell us about your product. AI will create the listing.": "உங்கள் தயாரிப்பு பற்றி சொல்லுங்கள். AI பட்டியலை உருவாக்கும்.",
        "Product Name": "தயாரிப்பு பெயர்",
        "Describe your product": "உங்கள் தயாரிப்பை விவரியுங்கள்",
        "Input Language": "உள்ளீட்டு மொழி",
        "Generate AI Catalog": "AI பட்டியலை உருவாக்கு",
        "AI GENERATED": "AI உருவாக்கியது",
        "ENGLISH": "ஆங்கிலம்",
        "हिन्दी": "இந்தி",
        "SEO KEYWORDS": "SEO முக்கிய வார்த்தைகள்",
        "STEP 03": "படி 03",
        "Dynamic Pricing Assistant": "டைனமிக் விலை உதவியாளர்",
        "Get a competitive price recommendation.": "போட்டி விலை பரிந்துரையைப் பெறுங்கள்.",
        "Raw Material Cost": "மூலப்பொருள் செலவு",
        "Crafting / Labour Cost": "கைவினை / உழைப்பு செலவு",
        "Other Costs": "இதர செலவுகள்",
        "Analyze Market Price": "சந்தை விலையை பகுப்பாய்வு செய்",
        "AI RECOMMENDED PRICE": "AI பரிந்துரைத்த விலை",
        "Based on estimated market demand, production costs and competitive pricing.": "மதிப்பிடப்பட்ட சந்தை தேவை, உற்பத்தி செலவுகள் மற்றும் போட்டி விலையின் அடிப்படையில்.",
        "AI Confidence": "AI நம்பிக்கை",
        "STEP 04": "படி 04",
        "Market Linkage": "சந்தை இணைப்பு",
        "Discover potential markets for your products.": "உங்கள் தயாரிப்புகளுக்கான சாத்தியமான சந்தைகளைக் கண்டறியுங்கள்.",
        "AI MARKET MATCH": "AI சந்தை பொருத்தம்",
        "We found 24 potential buyers for your products.": "உங்கள் தயாரிப்புகளுக்கு 24 சாத்தியமான வாங்குபவர்களை நாங்கள் கண்டறிந்துள்ளோம்.",
        "B2B DIRECT SOURCING": "B2B நேரடி ஆதாரம்",
        "Verified Artisan Clusters": "சரிபார்க்கப்பட்ட கைவினைஞர் கிளஸ்டர்கள்",
        "Request Custom Bulk Quote →": "மொத்த விலையைக் கோருங்கள் →",
        "Contact Cooperative & Order": "கூட்டுறவு அமைப்பைத் தொடர்புகொண்டு ஆர்டர் செய்யுங்கள்",
        "OUR IMPACT": "எங்கள் தாக்கம்",
        "From local craftsmanship to global opportunity.": "உள்ளூர் கைவினைத்திறனிலிருந்து உலகளாவிய வாய்ப்பிற்கு.",
        "KarigarAI reduces the digital barrier for marginalized artisans and helps them access continuous, year-round markets.": "காரிகர்AI கைவினைஞர்களுக்கான டிஜிட்டல் தடையைக் குறைத்து, ஆண்டு முழுவதும் தொடர்ச்சியான சந்தைகளை அணுக உதவுகிறது.",
        "Days of Market Access": "சந்தை அணுகல் நாட்கள்",
        "Digital Reach Potential": "டிஜிட்டல் சென்றடையும் திறன்",
        "AI Business Assistance": "AI வணிக உதவி",
        "AI-driven market linkage for artisans.": "கைவினைஞர்களுக்கான AI-இயங்கும் சந்தை இணைப்பு.",
        "Built for Smart India Hackathon": "ஸ்மார்ட் இந்தியா ஹேக்கத்தானுக்காக உருவாக்கப்பட்டது"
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
    const savedUser = localStorage.getItem("karigar_user");
    if (savedUser) currentUser = JSON.parse(savedUser);
    const savedProds = localStorage.getItem("karigar_custom_products");
    if (savedProds) customSellerProducts = JSON.parse(savedProds);
} catch (e) {
    console.warn("localStorage init error:", e);
}


/* ================= USER AUTH, EMAIL OTP & ROLE MANAGEMENT ================= */

let selectedRoleInModal = "seller";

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
    const modal = document.getElementById("authModal");
    if (modal) {
        modal.classList.remove("hidden");
        selectRole((currentUser && currentUser.role) || "seller");
        resetOtpState("");
    }
}

function closeAuthModal() {
    if (!currentUser) {
        alert("Please select your role and log in to continue.");
        return;
    }
    const modal = document.getElementById("authModal");
    if (modal) modal.classList.add("hidden");
}

function selectRole(role) {
    selectedRoleInModal = role;
    const sellerCard = document.getElementById("roleCardSeller");
    const buyerCard = document.getElementById("roleCardBuyer");
    const submitBtn = document.getElementById("authSubmitBtn");
    const nameInput = document.getElementById("authUserName");
    const aadhaarBlock = document.getElementById("sellerAadhaarBlock");

    if (role === "seller") {
        if (sellerCard) sellerCard.classList.add("active");
        if (buyerCard) buyerCard.classList.remove("active");
        if (aadhaarBlock) aadhaarBlock.classList.remove("hidden");
        if (submitBtn) submitBtn.innerText = "✦ Enter KarigarAI as Seller";
        if (nameInput && (!nameInput.value || nameInput.value.includes("Buyer") || nameInput.value.includes("Retailer"))) {
            nameInput.value = "Ramesh Kumar (Artisan)";
        }
    } else {
        if (buyerCard) buyerCard.classList.add("active");
        if (sellerCard) sellerCard.classList.remove("active");
        if (aadhaarBlock) aadhaarBlock.classList.add("hidden");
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
        showAadhaarError("Error: Please upload a clear JPG or PNG image of a valid ID card.");
        event.target.value = "";
        return;
    }

    if (promptEl) promptEl.style.display = "none";
    if (selectedEl) {
        selectedEl.style.display = "block";
        selectedEl.style.color = "#8b6528";
        selectedEl.innerHTML = "⏳ Verifying card clarity, face & ID details...";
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
            showAadhaarError("Error: Image is blurry or unclear. Upload a valid card.");
            event.target.value = "";
            return;
        }

        const hasClearFace = await checkCardFaceClear(imgElem);
        if (!hasClearFace) {
            showAadhaarError("Error: Photo/face on the card is not clear. Upload a valid card.");
            event.target.value = "";
            return;
        }

        if (typeof Tesseract !== "undefined") {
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
                showAadhaarError("Error: Invalid image. Upload a valid card.");
                event.target.value = "";
                return;
            }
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
        showAadhaarError("Error: Could not read image. Upload a valid card.");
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
        alert("Please enter a valid email address first.");
        if (contactInput) contactInput.focus();
        return;
    }

    if (!GOOGLE_OTP_SCRIPT_URL) {
        alert("Google Apps Script Web App URL is missing.");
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
        statusText.innerText = "Sending 6-digit OTP to " + email + "...";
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
            statusText.innerText = "✓ 6-digit OTP sent to " + email + " (check Spam/Inbox, valid 5 mins).";
        }
        if (sendBtn) sendBtn.innerText = "Resend OTP";
    } catch (error) {
        console.error("OTP send error:", error);
        if (statusText) {
            statusText.style.color = "#dc2626";
            statusText.innerText = "Could not send OTP: " + error.message;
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
        alert("Please click 'Send OTP' first.");
        return;
    }

    if (Date.now() > otpExpiryTime) {
        isEmailOtpVerified = false;
        if (statusText) {
            statusText.style.color = "#dc2626";
            statusText.innerText = "✗ OTP expired. Click 'Resend OTP' for a new code.";
        }
        return;
    }

    if (enteredOtp === generatedEmailOtp) {
        isEmailOtpVerified = true;
        const currentEmail = contactInput ? contactInput.value.trim().toLowerCase() : lastOtpEmail;
        if (currentEmail) markEmailAsVerified(currentEmail);
        if (statusText) {
            statusText.style.color = "#166534";
            statusText.innerText = "✓ Email OTP verified!";
        }
    } else {
        isEmailOtpVerified = false;
        if (statusText) {
            statusText.style.color = "#dc2626";
            statusText.innerText = "✗ Invalid 6-digit OTP. Please try again.";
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
        alert("Google account email not found. Please enter your email address.");
        return;
    }

    if (isEmailAlreadyVerified(email)) {
        isEmailOtpVerified = true;
        lastOtpEmail = email.toLowerCase();
        applyUserLogin(selectedRoleInModal, displayName, email);
        closeAuthModal();
        return;
    }

    isEmailOtpVerified = false;
    const statusText = document.getElementById("otpStatusText");
    if (statusText) {
        statusText.style.color = "#8b6528";
        statusText.innerText = "New Google account detected. Sending 6-digit OTP to " + email + "...";
    }

    await sendEmailOtp();
    const otpInput = document.getElementById("otpInput");
    if (otpInput) otpInput.focus();
}

async function loginWithGoogle() {
    if (typeof firebase === "undefined" || !firebase.apps.length) {
        alert("Firebase SDK not initialized. Please check your internet connection.");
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
    selectRole(role);
    const nameInput = document.getElementById("authUserName");
    const contactInput = document.getElementById("authUserContact");

    if (role === "seller") {
        nameInput.value = "Ramesh Kumar (Artisan)";
        contactInput.value = "demo.seller@karigarai.in";
    } else {
        nameInput.value = "Priya Sharma (Craft Boutique Buyer)";
        contactInput.value = "demo.buyer@karigarai.in";
    }

    markEmailAsVerified(contactInput.value);
    isEmailOtpVerified = true;
    applyUserLogin(role, nameInput.value, contactInput.value);
    closeAuthModal();
}

function handleAuthSubmit(event) {
    event.preventDefault();
    const nameInput = document.getElementById("authUserName");
    const contactInput = document.getElementById("authUserContact");
    const otpInput = document.getElementById("otpInput");

    const name = nameInput ? nameInput.value.trim() : "User";
    const contact = contactInput ? contactInput.value.trim() : "";
    const normalizedEmail = contact.toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
        alert("Please enter a valid email address and verify the 6-digit OTP.");
        return;
    }

    if (!isEmailAlreadyVerified(normalizedEmail)) {
        if (!isEmailOtpVerified || normalizedEmail !== lastOtpEmail) {
            if (generatedEmailOtp && otpInput && otpInput.value.trim() === generatedEmailOtp && Date.now() <= otpExpiryTime) {
                isEmailOtpVerified = true;
            } else {
                alert("Please click 'Send OTP' and verify the 6-digit code sent to your email.");
                return;
            }
        }
        markEmailAsVerified(normalizedEmail);
    }

    if (selectedRoleInModal === "seller" && !isSellerAadhaarValid) {
        alert("Error: Please upload a clear, valid card image before entering as Seller.");
        return;
    }

    applyUserLogin(selectedRoleInModal, name, contact);
    closeAuthModal();
}

function applyUserLogin(role, name, contact) {
    currentUser = { role, name, contact };
    try {
        localStorage.setItem("karigar_user", JSON.stringify(currentUser));
    } catch (e) {}

    updateUIRole();

    const roleName = role === "seller" ? "Artisan / Seller" : "Buyer / Retailer";
    alert(
        `Welcome, ${name}!\n\n` +
        `Logged in as ${roleName}.\n` +
        (role === "seller"
            ? "Your AI Creator Studio, Pricing & Auto-Cataloger are ready."
            : "Available artisan products and direct maker orders are ready.")
    );
}

function updateUIRole() {
    if (!currentUser) {
        openAuthModal();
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
        roleBadge.innerText = isSeller ? "Seller" : "Buyer";
        roleBadge.style.color = isSeller ? "#8b6528" : "#2f6f4e";
    }

    if (notifIcon) notifIcon.innerText = isSeller ? "✦" : "🛍";
    if (notifText) {
        notifText.innerHTML = isSeller
            ? `Logged in as <strong>${currentUser.name} (Seller Mode)</strong>. AI creator studio, dynamic pricing, and cataloger are active.`
            : `Logged in as <strong>${currentUser.name} (Buyer Mode)</strong>. Showing available handmade crafts and direct artisan order options.`;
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

    if (!isSeller) {
        hideAllWorkspaces();
    }

    renderCustomProductsToBuyerGrid();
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


/* ================= BUYER SOURCING & ORDERING ================= */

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

function deleteCustomProduct(productId) {
    customSellerProducts = customSellerProducts.filter(item => item.id !== productId);
    try {
        localStorage.setItem("karigar_custom_products", JSON.stringify(customSellerProducts));
    } catch (e) {}
    renderCustomProductsToBuyerGrid();
}

function renderCustomProductsToBuyerGrid() {
    const grid = document.getElementById("productsGrid");
    if (!grid) return;

    grid.innerHTML = "";

    const isSeller = !currentUser || currentUser.role === "seller";

    if (!customSellerProducts || customSellerProducts.length === 0) {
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

function publishSellerProduct() {
    const nameElem = document.getElementById("productName");
    const descElem = document.getElementById("productDescription");
    const priceElem = document.getElementById("recommendedPrice");
    const stockElem = document.getElementById("sellerStockInput");

    const rawName = (nameElem && nameElem.value.trim()) || "Handcrafted Artisan Craft";
    const rawDesc = (descElem && descElem.value.trim()) || "Handmade · Eco-friendly · Artisan Made";
    const priceText = (priceElem && priceElem.innerText) || "₹1,250";
    const numericPrice = Number(priceText.replace(/[^\d]/g, "")) || 1250;
    const userStock = Math.max(0, Number(stockElem && stockElem.value) || 0);
    const category = detectCraftCategory(rawName + " " + rawDesc);

    const newProduct = {
        id: "prod_" + Date.now(),
        name: rawName,
        subtitle: rawDesc.slice(0, 65),
        price: numericPrice,
        category: category,
        stock: userStock,
        image: currentProcessedImage || null
    };

    customSellerProducts.unshift(newProduct);
    try {
        localStorage.setItem("karigar_custom_products", JSON.stringify(customSellerProducts));
    } catch (e) {}

    renderCustomProductsToBuyerGrid();

    alert(
        `🎉 Product Published Successfully!\n\n` +
        `"${newProduct.name}" (${"₹" + newProduct.price.toLocaleString("en-IN")} · Stock: ${newProduct.stock} pcs) is now live for Buyers in Available Handmade Crafts.`
    );
}

function setCategoryFilter(category, buttonElement) {
    activeCategoryFilter = category;
    document.querySelectorAll(".category-pills .pill").forEach(p => p.classList.remove("active"));
    if (buttonElement) buttonElement.classList.add("active");
    filterBuyerProducts();
}

function filterBuyerProducts() {
    const searchVal = (document.getElementById("buyerSearchInput")?.value || "").toLowerCase().trim();
    const cards = document.querySelectorAll("#productsGrid .product-card");

    cards.forEach(card => {
        const cardCategory = card.getAttribute("data-category") || "";
        const cardName = (card.getAttribute("data-name") || "").toLowerCase();

        const matchesCategory = activeCategoryFilter === "all" || cardCategory === activeCategoryFilter;
        const matchesSearch = !searchVal || cardName.includes(searchVal) || cardCategory.includes(searchVal);

        if (matchesCategory && matchesSearch) {
            card.style.display = "flex";
        } else {
            card.style.display = "none";
        }
    });
}

function orderProduct(name, price) {
    const modal = document.getElementById("orderModal");
    const nameInput = document.getElementById("orderProductName");
    const priceInput = document.getElementById("orderProductPrice");
    const qtyInput = document.getElementById("orderQuantity");

    if (nameInput) nameInput.value = name;
    if (priceInput) priceInput.value = price;
    if (qtyInput) qtyInput.value = "1";

    if (modal) modal.classList.remove("hidden");
}

function closeOrderModal() {
    const modal = document.getElementById("orderModal");
    if (modal) modal.classList.add("hidden");
}

function handleOrderSubmit(event) {
    event.preventDefault();
    const name = document.getElementById("orderProductName")?.value || "Craft Item";
    const price = document.getElementById("orderProductPrice")?.value || "";
    const qty = Math.max(1, Number(document.getElementById("orderQuantity")?.value) || 1);
    const address = document.getElementById("orderAddress")?.value || "";

    const targetProd = customSellerProducts.find(p => p.name === name);
    if (targetProd) {
        if (qty > targetProd.stock) {
            alert(`Only ${targetProd.stock} pcs available in stock for "${name}".`);
            return;
        }
        targetProd.stock = Math.max(0, targetProd.stock - qty);
        try {
            localStorage.setItem("karigar_custom_products", JSON.stringify(customSellerProducts));
        } catch (e) {}
        renderCustomProductsToBuyerGrid();
    }

    closeOrderModal();

    alert(
        `🎉 Order Placed Successfully!\n\n` +
        `Item: ${name} (Qty: ${qty})\n` +
        `Price: ${price} each\n` +
        `Shipping to: ${address}\n\n` +
        `We have notified the artisan maker to dispatch your authentic handcrafted order.`
    );
}

function requestBulkQuote() {
    alert(
        "📦 B2B Bulk Sourcing Request Initiated!\n\n" +
        "We have forwarded your wholesale inquiry to the Artisan Craft Cluster Coordinator.\n" +
        "You will receive customized bulk pricing and sample dispatch details within 24 hours."
    );
}

function contactArtisan(clusterName) {
    alert(
        `✦ Connected to ${clusterName}!\n\n` +
        `Direct maker connection established.\n` +
        `You can now chat, discuss custom dimensions, and place wholesale craft orders.`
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
        alert("Please switch to Seller Mode to use AI creator tools.");
        openAuthModal();
        return;
    }

    hideAllWorkspaces();

    const section =
        document.getElementById(id);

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

function openMarket() {
    openWorkspace("market");
}


/* ================= IMAGE PREVIEW ================= */

function previewImage(event) {
    const file =
        event.target.files[0];

    if (!file) return;

    const reader =
        new FileReader();

    reader.onload = function(e) {
        const preview =
            document.getElementById("preview");
        const message =
            document.getElementById("uploadMessage");

        originalPreviewSrc = e.target.result;
        currentProcessedImage = originalPreviewSrc;

        preview.src = e.target.result;
        preview.classList.remove("hidden");
        message.classList.add("hidden");
    };

    reader.readAsDataURL(file);
}


/* ================= REAL CLIENT-SIDE AI IMAGE PROCESSING ================= */

// Image Loader Helper
function loadImageElement(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = (err) => reject(new Error("Image load error: " + err));
        img.src = src;
    });
}

// 1. Real AI Background Removal (Perimeter Color Sampling & Alpha Matting)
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

// 2. Real Lighting Correction (Auto-levels, Brightness, Contrast & Artisan Vibrance)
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

// 3. Real E-commerce Square Format (1000x1000 with Studio White Background)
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

// Main AI Image Enhancer function
async function enhanceImage() {
    const preview = document.getElementById("preview");

    if (preview.classList.contains("hidden") || !preview.src) {
        alert("Please upload a product image first.");
        return;
    }

    const button = document.querySelector("#studio .primary-btn");
    button.innerText = "✦ AI Enhancing...";
    button.disabled = true;

    const bgToggle = document.getElementById("bgRemovalToggle") || document.querySelectorAll("#studio .switch input")[0];
    const lightToggle = document.getElementById("lightingToggle") || document.querySelectorAll("#studio .switch input")[1];
    const ecomToggle = document.getElementById("ecommerceToggle") || document.querySelectorAll("#studio .switch input")[2];

    const doBgRemoval = bgToggle ? bgToggle.checked : true;
    const doLighting = lightToggle ? lightToggle.checked : true;
    const doEcommerce = ecomToggle ? ecomToggle.checked : true;

    const completedSteps = [];

    try {
        let currentSrc = originalPreviewSrc || preview.src;
        let imgElem = await loadImageElement(currentSrc);

        if (doBgRemoval) {
            currentSrc = applyBackgroundRemoval(imgElem);
            imgElem = await loadImageElement(currentSrc);
            completedSteps.push("✓ Background removed");
        }

        if (doLighting) {
            currentSrc = applyLightingCorrection(imgElem);
            imgElem = await loadImageElement(currentSrc);
            completedSteps.push("✓ Lighting corrected");
        }

        if (doEcommerce) {
            currentSrc = applyEcommerceFormat(imgElem);
            completedSteps.push("✓ E-commerce format optimized (1000×1000)");
        }

        preview.src = currentSrc;
        currentProcessedImage = currentSrc;

        button.innerText = "✓ AI Enhancement Complete";
        button.disabled = false;

        const summary = completedSteps.length > 0
            ? completedSteps.join("\n")
            : "No enhancements selected.";

        setTimeout(() => {
            alert(`AI enhancement completed!\n\n${summary}`);
        }, 150);

    } catch (err) {
        console.error("AI enhancement error:", err);
        button.innerText = "✦ Enhance with AI";
        button.disabled = false;
        alert("AI enhancement notice: Partial processing applied. Your original image is preserved.");
    }
}


/* ================= REAL CLIENT-SIDE TRANSLATION PIPELINE ================= */

async function translateTextClientSide(text, targetLang, sourceLang = "auto") {
    if (!text || !text.trim()) return text;
    const clean = text.trim();
    const tLang = (targetLang || "en").split("-")[0];
    const sLang = (sourceLang || "en").split("-")[0];

    if (tLang === sLang) return clean;

    if (i18nCache[tLang] && i18nCache[tLang][clean]) {
        return i18nCache[tLang][clean];
    }

    if (tLang === "en") {
        for (const langKey of ["hi", "ta"]) {
            const dict = i18nCache[langKey] || {};
            for (const [enKey, val] of Object.entries(dict)) {
                if (val === clean) return enKey;
            }
        }
    }

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000);

        const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=${sLang}|${tLang}`;
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);

        if (res.ok) {
            const data = await res.json();
            const translated = data?.responseData?.translatedText;
            if (translated && !translated.toLowerCase().includes("warning")) {
                if (!i18nCache[tLang]) i18nCache[tLang] = {};
                i18nCache[tLang][clean] = translated;
                return translated;
            }
        }
    } catch (e) {
        console.warn("Client translation lookup note:", e);
    }

    return clean;
}


/* ================= VOICE INPUT (WEB SPEECH API) ================= */

function startVoice() {
    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        alert("Voice recognition is not supported in this browser.");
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

    button.innerText = "●";

    recognition.start();

    recognition.onresult = async function(event) {
        const transcript = event.results[0][0].transcript;

        document.getElementById("productDescription").value = transcript;
        button.innerText = "🎙";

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
        button.innerText = "🎙";
        if (translatingIndicator) translatingIndicator.classList.add("hidden");
        alert("Voice input could not be detected. Please try again.");
    };

    recognition.onend = function() {
        button.innerText = "🎙";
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

    resultName.innerText = name;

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

    english.innerText =
        `Discover our beautifully handcrafted ${enName}, ` +
        `created by skilled Indian artisans using traditional ` +
        `craftsmanship. ${enDesc || "Each piece is carefully made with attention to detail, making it unique and authentic."} ` +
        `Perfect for customers who value traditional craftsmanship, ` +
        `quality and sustainable handmade products.`;

    hindi.innerText =
        `यह सुंदर हस्तनिर्मित ${hiName} ` +
        `कुशल भारतीय कारीगरों द्वारा पारंपरिक शिल्प कौशल से बनाया गया है। ` +
        `${hiDesc || "हर उत्पाद को विशेष ध्यान और मेहनत से तैयार किया गया है।"} ` +
        `यह उन ग्राहकों के लिए एक शानदार विकल्प है जो पारंपरिक कला और हस्तनिर्मित उत्पादों को पसंद करते हैं।`;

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

    result.classList.remove("hidden");

    result.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}


/* ================= DYNAMIC PRICING ================= */

function calculatePrice() {
    const material =
        Number(
            document.getElementById(
                "materialCost"
            ).value
        ) || 0;

    const labour =
        Number(
            document.getElementById(
                "labourCost"
            ).value
        ) || 0;

    const other =
        Number(
            document.getElementById(
                "otherCost"
            ).value
        ) || 0;

    const totalCost =
        material +
        labour +
        other;

    const marketMultiplier = 1.35;

    const recommended =
        Math.round(
            totalCost *
            marketMultiplier
        );

    document.getElementById(
        "recommendedPrice"
    ).innerText =
        "₹" +
        recommended.toLocaleString("en-IN");

    const range =
        document.querySelectorAll(
            ".price-range strong"
        );

    const low =
        Math.round(
            recommended * .85
        );

    const high =
        Math.round(
            recommended * 1.17
        );

    if (range.length >= 3) {
        range[0].innerText =
            "₹" +
            low.toLocaleString("en-IN");

        range[1].innerText =
            "₹" +
            recommended.toLocaleString("en-IN");

        range[2].innerText =
            "₹" +
            high.toLocaleString("en-IN");
    }

    alert(
        "AI Market Analysis Complete!\n\n" +
        "Production Cost: ₹" +
        totalCost.toLocaleString("en-IN") +
        "\nRecommended Price: ₹" +
        recommended.toLocaleString("en-IN")
    );
}


/* ================= FULL-PAGE UI TRANSLATION ================= */

function collectTranslatableTextNodes() {
    const containers = [
        document.querySelector("header"),
        document.querySelector("main"),
        document.querySelector("footer"),
        document.getElementById("authModal"),
        document.getElementById("orderModal")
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
                const isNumericOrSymbol = /^[\d\s₹.,★%+\-×/()·–—✦♢↗🏪🛒🏛🌎🎙📷✎◉⇄🛍🔍🎋🧵🏺🪔]+$/.test(text);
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
    ensurePublishProductButtonInPricing();
});

// Close modals when clicking outside
window.addEventListener("click", function(event) {
    const authModal = document.getElementById("authModal");
    const orderModal = document.getElementById("orderModal");
    if (event.target === authModal) closeAuthModal();
    if (event.target === orderModal) closeOrderModal();
});

// Publish Product Button Handler
document.addEventListener(
    "click",
    function(event) {
        const targetBtn = event.target.closest("button");
        if (targetBtn && targetBtn.innerText.trim() === "Publish Product") {
            publishSellerProduct();
        }
    }
);

function ensurePublishProductButtonInPricing() {
    const costForm = document.querySelector("#pricing .cost-form");
    if (costForm && !document.getElementById("sellerStockInput")) {
        const analyzeBtn = costForm.querySelector("button");
        const stockLabel = document.createElement("label");
        stockLabel.innerText = "Available Stock (Pieces)";

        const stockInput = document.createElement("input");
        stockInput.type = "number";
        stockInput.id = "sellerStockInput";
        stockInput.value = "10";
        stockInput.min = "0";

        costForm.insertBefore(stockLabel, analyzeBtn);
        costForm.insertBefore(stockInput, analyzeBtn);
    }

    const priceResult = document.querySelector("#pricing .price-result");
    if (!priceResult) return;

    const publishButtons = Array.from(priceResult.querySelectorAll("button")).filter(
        btn => btn.innerText.includes("Publish Product")
    );

    if (publishButtons.length > 0) {
        publishButtons.slice(1).forEach(extraBtn => extraBtn.remove());
        return;
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "dynamicPublishProductBtn";
    btn.className = "primary-btn full";
    btn.style.marginTop = "18px";
    btn.innerText = "✦ Publish Product";
    btn.onclick = publishSellerProduct;

    priceResult.appendChild(btn);
}

const originalCalculatePriceFn = calculatePrice;
calculatePrice = function() {
    originalCalculatePriceFn();
    ensurePublishProductButtonInPricing();
};
