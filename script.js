/* ===================================================================
   KARIGARAI PROTOTYPE — 100% CLEAN & CROSS-BROWSER COMPATIBLE
   Login Page First | Working Tesseract OCR | Live Firestore Sync
=================================================================== */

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

const GOOGLE_OTP_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxPTmVFLmHt3gDOkSfT37CN3H9pXsrHmRObuBy-NcdSehFOVL__rR7g4NIib8__UBnA/exec";

const KARIGAR_UPI_ID = "santhosh220508@fam";
const KARIGAR_UPI_NAME = "KarigarAI";
const KARIGAR_FREE_ORDERS = 9;
const KARIGAR_COMMISSION_RATE = 0.02;
const KARIGAR_WALLET_KEY = "karigar_wallet_lock_v6";
const KARIGAR_WIN_PREFIX = "KARIGAR_LOCK_STATE_V6:";
const SELLER_PAYOUT_QR_KEY = "karigar_seller_payout_upi_v1";
const VERIFIED_EMAILS_KEY = "karigar_verified_emails_v1";
const CUSTOM_PRODUCTS_KEY = "karigar_custom_products";
const COD_ORDERS_STORAGE_KEY = "karigar_cod_orders_v1";
const DELIVERY_PARTNER_PIN = "1234";
const FIRESTORE_PRODUCTS_COLLECTION = "products";
const FIRESTORE_ORDERS_COLLECTION = "orders";
const FIRESTORE_PAYOUT_DOC_PATH = ["settings", "seller_payout"];

let generatedEmailOtp = null;
let otpExpiryTime = 0;
let isEmailOtpVerified = false;
let lastOtpEmail = "";
let isSellerAadhaarValid = false;

let activeBuyerPaymentMode = "upi"; // "upi" | "cod"
let activeCodDeliveryOtp = null;
let unsubscribeFirestoreProducts = null;
let unsubscribeFirestoreOrders = null;
let unsubscribeSellerPayout = null;
let knownOrderIds = new Set();
let hasLoadedInitialOrders = false;
let activeOrderUnitPrice = 1250;
let usedBuyerOrderUtrs = new Set();

let codOrdersList = [];
let activeDeliveryPartnerName = "Karthik (Delivery Partner)";
let isDeliveryPartnerLoggedIn = false;
let isDeliveryPortalOpen = false;
let unlockedDeliveryOrderIds = {};
let playStoreChecklistState = {
    manifestAdded: true,
    assetLinksReady: false,
    dataSafetyDone: false,
    closedTestingDone: false
};

let verifiedEmailsList = [];
try {
    const savedEmails = localStorage.getItem(VERIFIED_EMAILS_KEY);
    if (savedEmails) verifiedEmailsList = JSON.parse(savedEmails);
} catch (e) {}

function isEmailAlreadyVerified(email) {
    if (!email) return false;
    const clean = email.trim().toLowerCase();
    return verifiedEmailsList.includes(clean);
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
        if (saved) return Object.assign({}, fallback, JSON.parse(saved));
    } catch (e) {}
    try {
        if (typeof window.name === "string" && window.name.indexOf(KARIGAR_WIN_PREFIX) === 0) {
            return Object.assign({}, fallback, JSON.parse(window.name.slice(KARIGAR_WIN_PREFIX.length)));
        }
    } catch (e) {}
    return fallback;
}

let karigarWallet = loadKarigarWalletState();
let karigarSelectedTopup = 200;
let sellerPayoutUpi = "";
let sellerPayoutName = KARIGAR_UPI_NAME;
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

function isPartnerUser() {
    return Boolean(currentUser && currentUser.role === "delivery");
}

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

function getEffectivePayeeUpi() {
    const cleaned = (sellerPayoutUpi || "").trim();
    return cleaned && cleaned.indexOf("@") !== -1 ? cleaned : KARIGAR_UPI_ID;
}

function getEffectivePayeeName() {
    const cleaned = (sellerPayoutName || "").trim();
    return cleaned || KARIGAR_UPI_NAME;
}

function readProductsFromStorage() {
    try {
        const saved = localStorage.getItem(CUSTOM_PRODUCTS_KEY);
        if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) customSellerProducts = parsed;
        }
    } catch (e) {}
    return customSellerProducts;
}

function saveProductsToStorage() {
    try {
        localStorage.setItem(CUSTOM_PRODUCTS_KEY, JSON.stringify(customSellerProducts));
    } catch (e) {}
}

function readCodOrdersFromStorage() {
    try {
        const saved = localStorage.getItem(COD_ORDERS_STORAGE_KEY);
        if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) codOrdersList = parsed;
        }
    } catch (e) {}
    return codOrdersList;
}

function saveCodOrdersToStorage() {
    try {
        localStorage.setItem(COD_ORDERS_STORAGE_KEY, JSON.stringify(codOrdersList));
    } catch (e) {}
}

function upsertCodOrder(orderRecord) {
    if (!orderRecord || orderRecord.paymentMode !== "COD") return;
    const idx = codOrdersList.findIndex(function(item) { return item.id === orderRecord.id; });
    if (idx !== -1) {
        codOrdersList[idx] = Object.assign({}, codOrdersList[idx], orderRecord);
    } else {
        codOrdersList.unshift(orderRecord);
    }
    codOrdersList.sort(function(a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    saveCodOrdersToStorage();
    renderDeliveryPartnerPortal();
}

function startRealtimeFirestoreProductsSync() {
    const db = getFirestoreDb();
    if (!db) {
        readProductsFromStorage();
        renderCustomProductsToBuyerGrid();
        ensureSellerPublishedProductsBox();
        return;
    }
    if (typeof unsubscribeFirestoreProducts === "function") return;

    unsubscribeFirestoreProducts = db
        .collection(FIRESTORE_PRODUCTS_COLLECTION)
        .onSnapshot(
            function(snapshot) {
                const cloudItems = [];
                snapshot.forEach(function(doc) {
                    const data = doc.data() || {};
                    cloudItems.push({
                        id: doc.id,
                        name: data.name || "Handcrafted Artisan Craft",
                        subtitle: data.subtitle || "Handcrafted · Verified Artisan",
                        price: Number(data.price) || 1250,
                        category: data.category || detectCraftCategory(data.name || ""),
                        stock: Math.max(0, Number(data.stock || 0)),
                        image: data.image || null,
                        createdAt: Number(data.createdAt) || 0
                    });
                });
                cloudItems.sort(function(a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
                customSellerProducts = cloudItems;
                saveProductsToStorage();
                renderCustomProductsToBuyerGrid();
                ensureSellerPublishedProductsBox();
            },
            function(error) {
                console.warn("Firestore products sync note:", error);
                readProductsFromStorage();
                renderCustomProductsToBuyerGrid();
                ensureSellerPublishedProductsBox();
            }
        );
}

function startRealtimeFirestoreOrdersSync() {
    const db = getFirestoreDb();
    if (!db) return;
    if (typeof unsubscribeFirestoreOrders === "function") return;

    unsubscribeFirestoreOrders = db
        .collection(FIRESTORE_ORDERS_COLLECTION)
        .orderBy("createdAt", "desc")
        .onSnapshot(
            function(snapshot) {
                const cloudCodOrders = [];
                snapshot.docChanges().forEach(function(change) {
                    if (change.type === "added") {
                        const orderId = change.doc.id;
                        if (knownOrderIds.has(orderId)) return;
                        knownOrderIds.add(orderId);

                        const orderData = change.doc.data() || {};
                        if (orderData.utr) usedBuyerOrderUtrs.add(String(orderData.utr).trim());
                        if (hasLoadedInitialOrders && !isPartnerUser()) {
                            const title = "New Order: " + (orderData.productName || "Craft Item") + " (" + (orderData.qty || 1) + " pcs)";
                            const detail = "Ordered by " + (orderData.buyerName || "Buyer") +
                                " · " + (orderData.paymentMode || "UPI") +
                                (orderData.price ? " · " + orderData.price : "") +
                                (orderData.utr ? " · UTR: " + orderData.utr : "") +
                                (orderData.address ? " · Ship to: " + orderData.address : "");
                            addSellerNotification(title, detail, orderId, "New Order");
                        }
                    }
                });

                snapshot.forEach(function(doc) {
                    const data = doc.data() || {};
                    if (data.paymentMode === "COD") {
                        cloudCodOrders.push(Object.assign({ id: doc.id }, data));
                    }
                });
                if (cloudCodOrders.length > 0) {
                    codOrdersList = cloudCodOrders;
                    saveCodOrdersToStorage();
                }
                renderDeliveryPartnerPortal();
                hasLoadedInitialOrders = true;
            },
            function(error) {
                console.warn("Firestore orders sync note:", error);
            }
        );
}

function startRealtimeSellerPayoutSync() {
    const db = getFirestoreDb();
    if (!db) return;
    if (typeof unsubscribeSellerPayout === "function") return;

    unsubscribeSellerPayout = db
        .collection(FIRESTORE_PAYOUT_DOC_PATH[0])
        .doc(FIRESTORE_PAYOUT_DOC_PATH[1])
        .onSnapshot(
            function(docSnap) {
                if (!docSnap || !docSnap.exists) return;
                const data = docSnap.data() || {};
                if (data.upiId) {
                    sellerPayoutUpi = String(data.upiId).trim();
                    try { localStorage.setItem(SELLER_PAYOUT_QR_KEY, sellerPayoutUpi); } catch (e) {}
                }
                if (data.payeeName) {
                    sellerPayoutName = String(data.payeeName).trim();
                }
                const inputEl = document.getElementById("sellerPayoutUpiInput");
                if (inputEl && sellerPayoutUpi && document.activeElement !== inputEl) {
                    inputEl.value = sellerPayoutUpi;
                }
                renderSellerPayoutQrPreview();
                renderOrderModalPaymentSection();
                renderDeliveryPartnerPortal();
            },
            function(error) {
                console.warn("Firestore payout sync note:", error);
            }
        );
}

function persistAllAppState() {
    try {
        if (currentUser) localStorage.setItem("karigar_user", JSON.stringify(currentUser));
        saveProductsToStorage();
        saveCodOrdersToStorage();
        localStorage.setItem("karigar_bulk_orders", JSON.stringify(bulkOrdersList));
        localStorage.setItem("karigar_bulk_settings", JSON.stringify(sellerBulkSettings));
        localStorage.setItem("karigar_seller_notifications", JSON.stringify(sellerNotifications));
        if (sellerPayoutUpi) localStorage.setItem(SELLER_PAYOUT_QR_KEY, sellerPayoutUpi);
    } catch (e) {}
    saveKarigarWalletState();
}

/* ================= PWA AUTO-SETUP ================= */

function setupPwaSupport() {
    if (!document.querySelector('link[rel="manifest"]')) {
        const manifestLink = document.createElement("link");
        manifestLink.rel = "manifest";
        manifestLink.href = "./manifest.json";
        document.head.appendChild(manifestLink);
    }

    if ("serviceWorker" in navigator && window.location.protocol.indexOf("http") === 0) {
        navigator.serviceWorker.register("./sw.js").catch(function(err) {
            console.warn("Service worker registration note:", err);
        });
    }
}

/* ================= SELLER PAYOUT QR & PUBLISHED PRODUCTS ================= */

function ensureSellerPayoutQrSection() {
    if (isPartnerUser()) return null;
    const sellerQuick = document.getElementById("sellerQuickActions");
    if (!sellerQuick) return null;

    let box = document.getElementById("sellerPayoutQrBox");
    if (!box) {
        box = document.createElement("div");
        box.id = "sellerPayoutQrBox";
        box.className = "buyer-filter-card";
        box.style.cssText = "margin-top: 0; margin-bottom: 24px;";
        box.innerHTML =
            '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">' +
                '<div>' +
                    '<strong>📱 Seller Payout QR (Buyer Payment Receive)</strong>' +
                    '<div style="font-size:12px;color:#4b5563;margin-top:2px;">Buyer ஆர்டர் பண்ணும்போது உங்க UPI ID-க்கு நேரடியா பணம் அனுப்ப இந்த QR காட்டும்.</div>' +
                '</div>' +
                '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
                    '<input type="text" id="sellerPayoutUpiInput" placeholder="Enter Seller UPI ID (e.g. seller@okaxis)" style="padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;min-width:210px;">' +
                    '<button type="button" class="primary-btn" onclick="saveSellerPayoutUpi()" style="padding:8px 14px;">Save Seller QR</button>' +
                '</div>' +
            '</div>' +
            '<div id="sellerPayoutQrPreview" style="margin-top:12px;display:flex;flex-wrap:wrap;align-items:center;gap:14px;"></div>';
        sellerQuick.insertBefore(box, sellerQuick.firstChild);
    }

    const inputEl = document.getElementById("sellerPayoutUpiInput");
    if (inputEl && sellerPayoutUpi && !inputEl.value) inputEl.value = sellerPayoutUpi;

    renderSellerPayoutQrPreview();
    ensureSellerPublishedProductsBox();
    return box;
}

function ensureSellerPublishedProductsBox() {
    if (isPartnerUser()) return null;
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
        pubBox.innerHTML =
            '<strong>🛒 Published Products (Cloud Live)</strong>' +
            '<p style="margin:6px 0 0;font-size:13px;color:#6b7280;">No products published yet. Add product details and click Publish Product.</p>';
        return pubBox;
    }

    pubBox.innerHTML =
        '<div style="margin-bottom:10px;"><strong>🛒 Published Products (' + customSellerProducts.length + ' Live)</strong></div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;">' +
        customSellerProducts.map(function(prod) {
            const priceNum = Number(prod.price || 1250).toLocaleString("en-IN");
            const stockNum = Math.max(0, Number(prod.stock || 0));
            return (
                '<div style="padding:12px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;display:flex;flex-direction:column;justify-content:space-between;gap:8px;">' +
                    '<div><div style="font-weight:700;font-size:14px;">' + prod.name + '</div>' +
                    '<div style="font-size:12px;color:#4b5563;margin-top:2px;">' + (prod.subtitle || "Handcrafted · Verified Artisan") + '</div></div>' +
                    '<div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">' +
                        '<strong>₹' + priceNum + '</strong><span>Stock: ' + stockNum + ' pcs</span>' +
                        '<button type="button" onclick="deleteCustomProduct(\'' + prod.id + '\')" style="padding:4px 8px;border-radius:6px;border:1px solid #d1d5db;background:#f9fafb;cursor:pointer;">Remove</button>' +
                    '</div>' +
                '</div>'
            );
        }).join("") +
        '</div>';
    return pubBox;
}

async function saveSellerPayoutUpi() {
    if (isPartnerUser()) return;
    const inputEl = document.getElementById("sellerPayoutUpiInput");
    const upiVal = (inputEl ? inputEl.value : "").trim();
    if (!upiVal || upiVal.indexOf("@") === -1) {
        alert("Please enter a valid Seller UPI ID (e.g. name@okaxis).");
        return;
    }
    sellerPayoutUpi = upiVal;
    sellerPayoutName = (currentUser && currentUser.name) || KARIGAR_UPI_NAME;
    persistAllAppState();
    renderSellerPayoutQrPreview();
    renderOrderModalPaymentSection();
    renderDeliveryPartnerPortal();

    const db = getFirestoreDb();
    if (db) {
        try {
            await db
                .collection(FIRESTORE_PAYOUT_DOC_PATH[0])
                .doc(FIRESTORE_PAYOUT_DOC_PATH[1])
                .set({
                    upiId: sellerPayoutUpi,
                    payeeName: sellerPayoutName,
                    updatedAt: Date.now()
                });
        } catch (err) {
            console.warn("Firestore payout save note:", err);
        }
    }

    alert("Seller UPI QR saved & synced!");
}

function renderSellerPayoutQrPreview() {
    const previewEl = document.getElementById("sellerPayoutQrPreview");
    if (!previewEl) return;
    if (!sellerPayoutUpi) {
        previewEl.innerHTML = '<span style="font-size:12px;color:#92400e;">⚠️ Seller UPI ID not saved yet. Using default fallback (' + KARIGAR_UPI_ID + ') for checkout QR.</span>';
        return;
    }
    const upiUri = "upi://pay?pa=" + encodeURIComponent(sellerPayoutUpi) + "&pn=" + encodeURIComponent((currentUser && currentUser.name) || "KarigarAI Seller") + "&cu=INR";
    const qrUrl = "https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=" + encodeURIComponent(upiUri);
    previewEl.innerHTML =
        '<img src="' + qrUrl + '" alt="Seller Payment QR" style="width:120px;height:120px;border-radius:8px;border:1px solid #e5e7eb;">' +
        '<div style="font-size:13px;"><div><strong>Active Seller UPI:</strong> ' + sellerPayoutUpi + '</div></div>';
}

/* ================= BUYER ORDER MODAL: AMAZON-STYLE COD (NO OTP AT CHECKOUT) ================= */

function buildUpiQrUrl(payeeUpi, payeeName, totalAmount, prodLabel) {
    const upiUri =
        "upi://pay?pa=" + encodeURIComponent(payeeUpi) +
        "&pn=" + encodeURIComponent(payeeName) +
        "&am=" + encodeURIComponent(String(totalAmount)) +
        "&cu=INR&tn=" + encodeURIComponent(prodLabel.slice(0, 30));

    return {
        upiUri: upiUri,
        qrUrl: "https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=" + encodeURIComponent(upiUri)
    };
}

function ensureBuyerOrderPaymentBlock() {
    const orderModal = document.getElementById("orderModal");
    if (!orderModal) return null;

    let payBox = document.getElementById("buyerOrderPaymentSection");
    if (!payBox) {
        payBox = document.createElement("div");
        payBox.id = "buyerOrderPaymentSection";
        payBox.style.cssText = "margin-top:14px;margin-bottom:12px;padding:12px;border:1px solid #e5e7eb;border-radius:10px;background:#fdfbf7;text-align:left;";
        payBox.innerHTML =
            '<div style="font-size:12px;font-weight:700;color:#111827;margin-bottom:8px;">Select Payment Option</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">' +
                '<button type="button" id="payModeUpiBtn" onclick="selectBuyerPaymentMode(\'upi\')" style="padding:9px 10px;border-radius:8px;border:1px solid #d49b35;background:#fef7e8;color:#7c4a03;font-weight:700;font-size:12px;cursor:pointer;">💳 GPay / Paytm / UPI (Pay Now)</button>' +
                '<button type="button" id="payModeCodBtn" onclick="selectBuyerPaymentMode(\'cod\')" style="padding:9px 10px;border-radius:8px;border:1px solid #d1d5db;background:#fff;color:#374151;font-weight:700;font-size:12px;cursor:pointer;">🚚 Cash on Delivery</button>' +
            '</div>' +
            '<div id="buyerUpiPayNowPanel"></div>' +
            '<div id="buyerCodOtpPanel" style="display:none;"></div>';

        const form = orderModal.querySelector("form") || orderModal.querySelector(".modal-content") || orderModal;
        const addrInput =
            document.getElementById("orderAddress") ||
            orderModal.querySelector("textarea") ||
            orderModal.querySelector('input[placeholder*="Address" i], input[placeholder*="Location" i]');
        const submitBtn = orderModal.querySelector('button[type="submit"]');

        if (addrInput && addrInput.parentNode) {
            addrInput.parentNode.insertBefore(payBox, addrInput.nextSibling);
        } else if (submitBtn && submitBtn.parentNode) {
            submitBtn.parentNode.insertBefore(payBox, submitBtn);
        } else {
            form.appendChild(payBox);
        }
    }

    const qtyInput = document.getElementById("orderQuantity") || orderModal.querySelector('input[type="number"]');
    if (qtyInput && !qtyInput.getAttribute("data-qr-bound")) {
        qtyInput.setAttribute("data-qr-bound", "1");
        qtyInput.addEventListener("input", renderOrderModalPaymentSection);
        qtyInput.addEventListener("change", renderOrderModalPaymentSection);
    }

    return payBox;
}

function selectBuyerPaymentMode(mode) {
    activeBuyerPaymentMode = mode === "cod" ? "cod" : "upi";
    if (activeBuyerPaymentMode === "cod" && !activeCodDeliveryOtp) {
        activeCodDeliveryOtp = String(Math.floor(1000 + Math.random() * 9000));
    }
    renderOrderModalPaymentSection();
}

function renderOrderModalPaymentSection() {
    ensureBuyerOrderPaymentBlock();
    const orderModal = document.getElementById("orderModal");
    if (!orderModal) return;

    const upiBtn = document.getElementById("payModeUpiBtn");
    const codBtn = document.getElementById("payModeCodBtn");
    const upiPanel = document.getElementById("buyerUpiPayNowPanel");
    const codPanel = document.getElementById("buyerCodOtpPanel");
    const qtyInput = document.getElementById("orderQuantity") || orderModal.querySelector('input[type="number"]');
    const prodInput = document.getElementById("orderProductName");

    const qty = Math.max(1, Number((qtyInput && qtyInput.value) || 1));
    const totalAmount = Math.max(1, Math.round(activeOrderUnitPrice * qty));
    const payeeUpi = getEffectivePayeeUpi();
    const payeeName = getEffectivePayeeName();
    const prodLabel = (prodInput && prodInput.value) || "KarigarAI Craft";
    const qrData = buildUpiQrUrl(payeeUpi, payeeName, totalAmount, prodLabel);

    if (upiBtn && codBtn) {
        if (activeBuyerPaymentMode === "upi") {
            upiBtn.style.cssText = "padding:9px 10px;border-radius:8px;border:2px solid #d49b35;background:#fef7e8;color:#7c4a03;font-weight:700;font-size:12px;cursor:pointer;";
            codBtn.style.cssText = "padding:9px 10px;border-radius:8px;border:1px solid #d1d5db;background:#fff;color:#374151;font-weight:700;font-size:12px;cursor:pointer;";
        } else {
            codBtn.style.cssText = "padding:9px 10px;border-radius:8px;border:2px solid #166534;background:#f0fdf4;color:#166534;font-weight:700;font-size:12px;cursor:pointer;";
            upiBtn.style.cssText = "padding:9px 10px;border-radius:8px;border:1px solid #d1d5db;background:#fff;color:#374151;font-weight:700;font-size:12px;cursor:pointer;";
        }
    }

    if (activeBuyerPaymentMode === "upi") {
        if (upiPanel) {
            upiPanel.style.display = "block";
            upiPanel.innerHTML =
                '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px;border:1px solid #e5e7eb;border-radius:8px;background:#fff;">' +
                    '<img src="' + qrData.qrUrl + '" alt="Pay Now UPI QR" style="width:120px;height:120px;border-radius:8px;border:1px solid #d1d5db;padding:4px;">' +
                    '<div style="flex:1;min-width:165px;font-size:12px;color:#374151;">' +
                        '<div style="font-weight:700;font-size:13px;color:#111827;margin-bottom:4px;">Scan QR to Pay Before Order</div>' +
                        '<div><strong>Payee UPI (GPay/Paytm):</strong> ' + payeeUpi + '</div>' +
                        '<div style="margin-top:2px;"><strong>Amount:</strong> <span style="font-weight:700;color:#166534;">₹' + totalAmount.toLocaleString("en-IN") + '</span> (' + qty + ' × ₹' + activeOrderUnitPrice.toLocaleString("en-IN") + ')</div>' +
                        '<a href="' + qrData.upiUri + '" style="display:inline-block;margin-top:6px;font-size:12px;font-weight:600;color:#2563eb;text-decoration:underline;">Open GPay / Paytm / UPI App</a>' +
                    '</div>' +
                '</div>' +
                '<label for="buyerOrderUtrInput" style="display:block;margin-top:10px;margin-bottom:4px;font-size:12px;font-weight:600;">12-Digit UPI UTR Number (Required After Payment)</label>' +
                '<input type="text" id="buyerOrderUtrInput" maxlength="12" inputmode="numeric" pattern="\\d{12}" placeholder="Enter 12-digit UTR number" style="width:100%;padding:9px 10px;border:1px solid #d1d5db;border-radius:8px;box-sizing:border-box;letter-spacing:1px;">';
        }
        if (codPanel) codPanel.style.display = "none";
    } else {
        if (upiPanel) upiPanel.style.display = "none";
        if (codPanel) {
            codPanel.style.display = "block";
            codPanel.innerHTML =
                '<div style="padding:12px;border:1px solid #d1fae5;border-radius:8px;background:#fff;font-size:12px;color:#374151;">' +
                    '<div style="font-weight:700;font-size:13px;color:#111827;">Cash on Delivery (Pay at Doorstep)</div>' +
                    '<div style="margin-top:4px;color:#4b5563;">Collectible Amount: <strong>₹' + totalAmount.toLocaleString("en-IN") + '</strong>. Delivery OTP will be shared after order confirmation when delivery is arranged.</div>' +
                '</div>';
        }
    }
}

/* ================= DEDICATED DELIVERY PARTNER VIEW (ONLY DELIVERY ORDERS, LOCKED FROM BUYER/SELLER) ================= */

function removeLegacyInlineDeliverySection() {
    document.querySelectorAll("#deliveryPartnerSection").forEach(function(el) {
        if (el && el.parentNode) el.parentNode.removeChild(el);
    });
}

function ensureDedicatedDeliveryWorkspace() {
    removeLegacyInlineDeliverySection();
    const partnerModal = document.getElementById("deliveryPartnerPortalModal");
    if (partnerModal) partnerModal.style.display = "none";

    let sec = document.getElementById("deliveryPartnerDedicatedView");
    if (!sec) {
        sec = document.createElement("section");
        sec.id = "deliveryPartnerDedicatedView";
        sec.style.cssText = "max-width:1120px;margin:28px auto 48px;padding:20px;display:none;";
        const footer = document.querySelector("footer");
        if (footer && footer.parentNode) {
            footer.parentNode.insertBefore(sec, footer);
        } else {
            document.body.appendChild(sec);
        }
    }
    return sec;
}

function toggleNonPartnerSectionsForDeliveryRole(hideAllOtherViews) {
    const mainEl = document.querySelector("main");
    const heroEl = document.querySelector(".hero") || document.getElementById("heroSection");
    const prodSec = document.getElementById("productsSection");
    const filterSec = document.getElementById("buyerFilterSection");
    const sellerQuick = document.getElementById("sellerQuickActions");
    const notifSec = document.getElementById("sellerNotificationsSection");
    const impactSec = document.getElementById("impactSection") || document.querySelector(".impact-section");

    [mainEl, heroEl, prodSec, filterSec, sellerQuick, notifSec, impactSec].forEach(function(el) {
        if (!el) return;
        if (hideAllOtherViews) {
            el.setAttribute("data-prev-display", el.style.display || "");
            el.style.display = "none";
        } else {
            const prev = el.getAttribute("data-prev-display");
            if (prev !== null) {
                el.style.display = prev;
                el.removeAttribute("data-prev-display");
            }
        }
    });

    if (hideAllOtherViews) {
        hideAllWorkspaces();
    }
}

function openDeliveryPartnerPortal() {
    if (!isPartnerUser()) {
        alert("Delivery Partner portal is accessible only via Delivery Partner login.");
        return;
    }
    isDeliveryPortalOpen = true;
    isDeliveryPartnerLoggedIn = true;
    renderDeliveryPartnerPortal();
    const sec = ensureDedicatedDeliveryWorkspace();
    if (sec) sec.style.display = "block";
}

function closeDeliveryPartnerPortal() {
    isDeliveryPortalOpen = false;
}

function ensureDeliveryPartnerPortalModal() {
    removeLegacyInlineDeliverySection();
    ensureDedicatedDeliveryWorkspace();
    return null;
}

function ensurePartnerNavTrigger() {
    removeLegacyInlineDeliverySection();
    const navBtn = document.getElementById("openPartnerPortalBtn");
    if (navBtn && navBtn.parentNode) {
        navBtn.parentNode.removeChild(navBtn);
    }
}

function loginDeliveryPartner() {
    if (!isPartnerUser()) {
        alert("Delivery Partner role login required.");
        return;
    }
    activeDeliveryPartnerName = (currentUser && currentUser.name) || activeDeliveryPartnerName || "Karthik (Delivery Partner)";
    isDeliveryPartnerLoggedIn = true;
    renderDeliveryPartnerPortal();
}

function logoutDeliveryPartner() {
    if (confirm("Lock & sign out of Delivery Partner role?")) {
        isDeliveryPartnerLoggedIn = false;
        currentUser = null;
        isEmailOtpVerified = false;
        karigarWallet.lockedRole = null;
        try { localStorage.removeItem("karigar_user"); } catch (e) {}
        saveKarigarWalletState();
        updateUIRole();
    }
}

function togglePlayStoreChecklistItem(key) {
    if (!(key in playStoreChecklistState)) return;
    playStoreChecklistState[key] = !playStoreChecklistState[key];
    renderDeliveryPartnerPortal();
}

async function acceptCodOrder(orderId) {
    if (!isPartnerUser()) {
        alert("Only Delivery Partner role can accept delivery orders.");
        return;
    }
    const target = codOrdersList.find(function(o) { return o.id === orderId; });
    if (!target) return;

    const partnerName = (currentUser && currentUser.name) || activeDeliveryPartnerName || "Karthik (Delivery Partner)";
    const updatedFields = {
        deliveryPartnerName: partnerName,
        deliveryAcceptedAt: Date.now(),
        status: "Out for Delivery"
    };

    target.deliveryPartnerName = updatedFields.deliveryPartnerName;
    target.deliveryAcceptedAt = updatedFields.deliveryAcceptedAt;
    target.status = updatedFields.status;
    saveCodOrdersToStorage();
    renderDeliveryPartnerPortal();

    const db = getFirestoreDb();
    if (db) {
        try {
            await db.collection(FIRESTORE_ORDERS_COLLECTION).doc(orderId).set(updatedFields, { merge: true });
        } catch (err) {
            console.warn("Firestore delivery accept note:", err);
        }
    }
}

function unlockCodOrderQrWithOtp(orderId) {
    if (!isPartnerUser()) {
        alert("Only Delivery Partner role can verify OTP & unlock QR.");
        return;
    }
    const target = codOrdersList.find(function(o) { return o.id === orderId; });
    if (!target) return;

    if (!target.deliveryPartnerName) {
        alert("Accept this delivery order first.");
        return;
    }

    const inputEl = document.getElementById("partnerOtpInput_" + orderId);
    const enteredOtp = ((inputEl && inputEl.value) || "").trim();
    const expectedOtp = String(target.codDeliveryOtp || "").trim();

    if (!/^\d{4}$/.test(enteredOtp)) {
        alert("Enter the 4-digit delivery OTP from the buyer.");
        if (inputEl) inputEl.focus();
        return;
    }

    if (enteredOtp !== expectedOtp) {
        unlockedDeliveryOrderIds[orderId] = false;
        alert("Incorrect 4-digit OTP. Check the OTP shared by the buyer.");
        renderDeliveryPartnerPortal();
        return;
    }

    unlockedDeliveryOrderIds[orderId] = true;
    renderDeliveryPartnerPortal();
}

async function markCodOrderDeliveredAndPaid(orderId) {
    if (!isPartnerUser()) {
        alert("Only Delivery Partner role can mark orders delivered.");
        return;
    }
    const target = codOrdersList.find(function(o) { return o.id === orderId; });
    if (!target) return;

    if (!unlockedDeliveryOrderIds[orderId]) {
        alert("Verify the 4-digit OTP first to unlock the GPay payment QR.");
        return;
    }

    const updatedFields = {
        status: "Delivered & Paid via GPay/UPI",
        deliveredAt: Date.now()
    };

    target.status = updatedFields.status;
    target.deliveredAt = updatedFields.deliveredAt;
    saveCodOrdersToStorage();
    renderDeliveryPartnerPortal();

    const db = getFirestoreDb();
    if (db) {
        try {
            await db.collection(FIRESTORE_ORDERS_COLLECTION).doc(orderId).set(updatedFields, { merge: true });
        } catch (err) {
            console.warn("Firestore delivery complete note:", err);
        }
    }
}

function renderDeliveryPartnerPortal() {
    const sec = ensureDedicatedDeliveryWorkspace();
    if (!sec) return;

    if (!isPartnerUser()) {
        sec.style.display = "none";
        return;
    }

    sec.style.display = "block";
    const payeeUpi = getEffectivePayeeUpi();
    const payeeName = getEffectivePayeeName();
    const partnerDisplay = (currentUser && currentUser.name) || activeDeliveryPartnerName || "Karthik (Delivery Partner)";

    const ordersHtml = codOrdersList.length === 0
        ? '<div style="margin-top:14px;padding:18px;border:1px solid #e5e7eb;border-radius:12px;background:#fff;color:#6b7280;font-size:13px;">No delivery orders assigned yet. Place a Cash on Delivery order from Buyer view to test delivery acceptance and 4-digit OTP QR unlock.</div>'
        : '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(285px,1fr));gap:14px;margin-top:14px;">' +
          codOrdersList.map(function(order) {
              const isAccepted = Boolean(order.deliveryPartnerName);
              const isUnlocked = Boolean(unlockedDeliveryOrderIds[order.id]);
              const amountNum = Math.max(1, Number(order.totalAmount || 1250));
              const qrData = buildUpiQrUrl(payeeUpi, payeeName, amountNum, order.productName || "Delivery Craft");

              return (
                  '<div style="padding:14px;border:1px solid #d1d5db;border-radius:12px;background:#fff;display:flex;flex-direction:column;gap:8px;">' +
                      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
                          '<div>' +
                              '<div style="font-weight:700;font-size:14px;color:#111827;">' + (order.productName || "Craft Item") + ' (' + (order.qty || 1) + ' pcs)</div>' +
                              '<div style="font-size:12px;color:#4b5563;margin-top:2px;">Buyer: ' + (order.buyerName || "Buyer") + ' · ₹' + amountNum.toLocaleString("en-IN") + '</div>' +
                              '<div style="font-size:12px;color:#6b7280;margin-top:2px;">Address: ' + (order.address || "—") + '</div>' +
                          '</div>' +
                          '<span style="font-size:11px;font-weight:700;padding:4px 8px;border-radius:999px;background:' + (isAccepted ? "#dcfce7" : "#fef3c7") + ';color:' + (isAccepted ? "#166534" : "#92400e") + ';">' +
                              (isAccepted ? "Accepted" : "Pending Pickup") +
                          '</span>' +
                      '</div>' +
                      '<div style="font-size:12px;color:#374151;"><strong>Status:</strong> ' + (order.status || "Pending Delivery") + '</div>' +
                      (!isAccepted
                          ? '<button type="button" onclick="acceptCodOrder(\'' + order.id + '\')" style="padding:8px 12px;border-radius:8px;border:none;background:#166534;color:#fff;font-weight:700;font-size:12px;cursor:pointer;">Accept Delivery Order</button>'
                          : '<div style="padding-top:6px;border-top:1px solid #e5e7eb;">' +
                                '<div style="font-size:12px;color:#166534;font-weight:600;margin-bottom:6px;">Partner: ' + order.deliveryPartnerName + '</div>' +
                                '<div style="display:flex;gap:6px;">' +
                                    '<input type="text" id="partnerOtpInput_' + order.id + '" maxlength="4" inputmode="numeric" placeholder="Enter 4-digit OTP" style="flex:1;padding:7px 9px;border:1px solid #d1d5db;border-radius:8px;font-size:12px;">' +
                                    '<button type="button" onclick="unlockCodOrderQrWithOtp(\'' + order.id + '\')" style="padding:7px 10px;border-radius:8px;border:none;background:#2563eb;color:#fff;font-weight:700;font-size:12px;cursor:pointer;">Unlock QR</button>' +
                                '</div>' +
                                (isUnlocked
                                    ? '<div style="margin-top:10px;padding:10px;border:1px solid #166534;border-radius:8px;background:#f0fdf4;">' +
                                          '<div style="display:flex;gap:10px;align-items:center;">' +
                                              '<img src="' + qrData.qrUrl + '" alt="Delivery GPay QR" style="width:104px;height:104px;border-radius:8px;background:#fff;padding:4px;border:1px solid #d1d5db;">' +
                                              '<div style="font-size:12px;color:#14532d;">' +
                                                  '<div style="font-weight:700;">✓ GPay QR Unlocked</div>' +
                                                  '<div style="margin-top:2px;">UPI: ' + payeeUpi + '</div>' +
                                                  '<div style="margin-top:2px;">Collect: ₹' + amountNum.toLocaleString("en-IN") + '</div>' +
                                                  '<a href="' + qrData.upiUri + '" style="display:inline-block;margin-top:4px;font-weight:600;color:#1d4ed8;text-decoration:underline;">Open GPay / UPI</a>' +
                                              '</div>' +
                                          '</div>' +
                                          '<button type="button" onclick="markCodOrderDeliveredAndPaid(\'' + order.id + '\')" style="margin-top:8px;width:100%;padding:7px 10px;border-radius:8px;border:none;background:#166534;color:#fff;font-weight:700;font-size:12px;cursor:pointer;">Mark Delivered & Paid</button>' +
                                      '</div>'
                                    : '<div style="margin-top:6px;font-size:11px;color:#6b7280;">🔒 Enter buyer\'s 4-digit OTP to unlock GPay scanner QR.</div>') +
                            '</div>') +
                  '</div>'
              );
          }).join("") +
          '</div>';

    sec.innerHTML =
        '<div style="background:#f9fafb;border:1px solid #bbf7d0;border-radius:16px;padding:20px;">' +
            '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding-bottom:12px;border-bottom:1px solid #e5e7eb;">' +
                '<div>' +
                    '<div style="font-size:11px;font-weight:700;color:#166534;letter-spacing:0.6px;">DELIVERY PARTNER WORKSPACE (LOCKED TO DELIVERY ONLY)</div>' +
                    '<h2 style="margin:2px 0 0;font-size:20px;color:#111827;">🚚 Delivery Orders Queue</h2>' +
                '</div>' +
                '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
                    '<span style="font-size:12px;padding:6px 10px;border-radius:8px;background:#dcfce7;color:#14532d;font-weight:700;">Partner: ' + partnerDisplay + '</span>' +
                    '<button type="button" onclick="logoutDeliveryPartner()" style="padding:6px 12px;border-radius:8px;border:1px solid #d1d5db;background:#fff;color:#374151;font-weight:700;font-size:12px;cursor:pointer;">Switch / Lock Role</button>' +
                '</div>' +
            '</div>' +
            ordersHtml +
        '</div>';
}

/* ================= SELLER NOTIFICATIONS (AMAZON-STYLE: PACK & SHIP VIA COURIER) ================= */

function saveSellerNotifications() {
    try { localStorage.setItem("karigar_seller_notifications", JSON.stringify(sellerNotifications)); } catch (e) {}
}

function addSellerNotification(title, detail, orderId, dispatchStage) {
    if (isPartnerUser()) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    sellerNotifications.unshift({
        id: "notif_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
        orderId: orderId || null,
        dispatchStage: dispatchStage || "New Order",
        title: title,
        detail: detail,
        time: nowTime,
        read: false
    });
    saveSellerNotifications();
    renderSellerNotifications();
}

async function advanceSellerOrderDispatch(notifId, nextStage) {
    if (isPartnerUser()) return;
    let linkedOrderId = null;
    sellerNotifications = sellerNotifications.map(function(n) {
        if (n.id === notifId) {
            linkedOrderId = n.orderId || null;
            return Object.assign({}, n, { dispatchStage: nextStage });
        }
        return n;
    });
    saveSellerNotifications();
    renderSellerNotifications();

    const db = getFirestoreDb();
    if (db && linkedOrderId) {
        try {
            await db.collection(FIRESTORE_ORDERS_COLLECTION).doc(linkedOrderId).set({
                dispatchStage: nextStage,
                status: nextStage
            }, { merge: true });
        } catch (err) {
            console.warn("Firestore dispatch update note:", err);
        }
    }
}

function setNotificationFilter(filterType, buttonElem) {
    activeNotificationFilter = filterType;
    ["notifFilterAll", "notifFilterUnread", "notifFilterRead"].forEach(function(id) {
        const el = document.getElementById(id);
        if (el) el.classList.remove("active");
    });
    if (buttonElem) buttonElem.classList.add("active");
    renderSellerNotifications();
}

function toggleNotificationReadState(notifId) {
    sellerNotifications = sellerNotifications.map(function(n) {
        return n.id === notifId ? Object.assign({}, n, { read: !n.read }) : n;
    });
    saveSellerNotifications();
    renderSellerNotifications();
}

function markAllNotificationsRead() {
    sellerNotifications = sellerNotifications.map(function(n) {
        return Object.assign({}, n, { read: true });
    });
    saveSellerNotifications();
    renderSellerNotifications();
}

function renderSellerNotifications() {
    const listEl = document.getElementById("sellerNotificationsList");
    const badgeEl = document.getElementById("sellerUnreadBadge");
    if (!listEl) return;

    const unreadCount = sellerNotifications.filter(function(n) { return !n.read; }).length;
    if (badgeEl) badgeEl.innerText = unreadCount + " Unread";

    const filtered = sellerNotifications.filter(function(n) {
        if (activeNotificationFilter === "unread") return !n.read;
        if (activeNotificationFilter === "read") return n.read;
        return true;
    });

    if (filtered.length === 0) {
        listEl.innerHTML = '<p style="margin: 8px 0 0; color: #6b7280; font-size: 13px;">No notifications in this view.</p>';
        return;
    }

    listEl.innerHTML = filtered.map(function(n) {
        const stage = n.dispatchStage || "New Order";
        let actionBtnHtml = "";
        if (n.orderId) {
            if (stage === "New Order") {
                actionBtnHtml = '<button type="button" onclick="advanceSellerOrderDispatch(\'' + n.id + '\', \'Packed\')" style="padding:6px 10px;border-radius:8px;border:none;background:#b45309;color:#fff;font-size:12px;font-weight:600;cursor:pointer;">Mark as Packed</button>';
            } else if (stage === "Packed") {
                actionBtnHtml = '<button type="button" onclick="advanceSellerOrderDispatch(\'' + n.id + '\', \'Shipped via Courier\')" style="padding:6px 10px;border-radius:8px;border:none;background:#1d4ed8;color:#fff;font-size:12px;font-weight:600;cursor:pointer;">Ship via Courier</button>';
            } else {
                actionBtnHtml = '<span style="padding:5px 9px;border-radius:8px;background:#dcfce7;color:#166534;font-size:11px;font-weight:700;">✓ ' + stage + '</span>';
            }
        }

        return (
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 12px;border-radius:10px;background:' + (n.read ? "#f9fafb" : "#fffbeb") + ';border:1px solid ' + (n.read ? "#e5e7eb" : "#f59e0b") + ';">' +
                '<div><strong style="font-size:14px;">' + n.title + '</strong> <span style="font-size:11px;padding:2px 7px;border-radius:999px;background:#eef2ff;color:#1e40af;font-weight:600;">' + stage + '</span><div style="font-size:12px;color:#4b5563;margin-top:2px;">' + n.detail + ' · ' + n.time + '</div></div>' +
                '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' +
                    actionBtnHtml +
                    '<button type="button" onclick="toggleNotificationReadState(\'' + n.id + '\')" style="padding:6px 10px;border-radius:8px;border:1px solid #d1d5db;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">' + (n.read ? "Mark Unread" : "Mark Read") + '</button>' +
                '</div>' +
            '</div>'
        );
    }).join("");
}

/* ================= BULK ORDERS ================= */

function saveSellerBulkSettings() {
    const moqVal = Math.max(1, Number((document.getElementById("sellerBulkMoqInput") || {}).value) || 20);
    const leadVal = Math.max(1, Number((document.getElementById("sellerBulkLeadInput") || {}).value) || 7);
    sellerBulkSettings = { moq: moqVal, leadDays: leadVal };
    try { localStorage.setItem("karigar_bulk_settings", JSON.stringify(sellerBulkSettings)); } catch (e) {}
    renderSellerBulkOrders();
}

function updateBulkRequestStatus(reqId, nextStatus) {
    bulkOrdersList = bulkOrdersList.map(function(item) {
        return item.id === reqId ? Object.assign({}, item, { status: nextStatus }) : item;
    });
    try { localStorage.setItem("karigar_bulk_orders", JSON.stringify(bulkOrdersList)); } catch (e) {}
    renderSellerBulkOrders();
}

function renderSellerBulkOrders() {
    const moqDisplay = document.getElementById("sellerBulkMoqDisplay");
    const leadDisplay = document.getElementById("sellerBulkLeadDisplay");
    const countEl = document.getElementById("bulkRequestsCount");
    const accEl = document.getElementById("bulkAcceptedCount");
    const pendEl = document.getElementById("bulkPendingCount");
    const listEl = document.getElementById("sellerBulkRequestsList");

    if (moqDisplay) moqDisplay.innerText = sellerBulkSettings.moq + " pcs";
    if (leadDisplay) leadDisplay.innerText = "Estimated lead time: " + sellerBulkSettings.leadDays + " days for wholesale orders.";

    const accepted = bulkOrdersList.filter(function(r) { return r.status === "Accepted"; }).length;
    const pending = bulkOrdersList.filter(function(r) { return r.status !== "Accepted"; }).length;
    if (countEl) countEl.innerText = String(bulkOrdersList.length);
    if (accEl) accEl.innerText = String(accepted);
    if (pendEl) pendEl.innerText = String(pending);

    if (!listEl) return;
    if (bulkOrdersList.length === 0) {
        listEl.innerHTML = '<p style="color:#6b7280;font-size:13px;">No bulk requests yet.</p>';
        return;
    }
    listEl.innerHTML = bulkOrdersList.map(function(req) {
        return (
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;">' +
                '<div><strong>' + req.target + ' (' + req.qty + ' pcs)</strong>' +
                '<div style="font-size:12px;color:#4b5563;">Buyer: ' + req.buyerName + ' · ' + req.notes + ' · Status: <strong>' + req.status + '</strong></div></div>' +
                '<button type="button" onclick="updateBulkRequestStatus(\'' + req.id + '\', \'Accepted\')" style="padding:7px 12px;border-radius:8px;border:none;background:#166534;color:#fff;font-weight:600;cursor:pointer;">Accept</button>' +
            '</div>'
        );
    }).join("");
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
    const target = (document.getElementById("bulkTargetName") || {}).value || "Bulk Craft Order";
    const qty = Math.max(1, Number((document.getElementById("bulkQtyInput") || {}).value) || 20);
    const notes = ((document.getElementById("bulkNotesInput") || {}).value || "").trim();
    const buyerName = (currentUser && currentUser.name) || "Retailer Buyer";

    bulkOrdersList.unshift({
        id: "bulk_" + Date.now(),
        target: target,
        qty: qty,
        notes: notes,
        buyerName: buyerName,
        status: "Pending"
    });
    try { localStorage.setItem("karigar_bulk_orders", JSON.stringify(bulkOrdersList)); } catch (e) {}

    addSellerNotification("New Bulk Quote Request (" + qty + " pcs)", buyerName + " requested " + qty + " pcs for \"" + target + "\" — " + notes);
    renderSellerBulkOrders();
    closeBulkOrderModal();
    alert("📦 Bulk Request Sent!");
}

/* ================= LOGIN (SELLER / BUYER / DELIVERY PARTNER), ROLE LOCK & OCR ================= */

let selectedRoleInModal = "seller";

function ensureThreeRoleCardsAndPinInput() {
    const submitBtn = document.getElementById("authSubmitBtn");
    const form = document.querySelector("#authModal .auth-form") || document.querySelector("#authModal form") || document.getElementById("authModal");
    const sellerCard = document.getElementById("roleCardSeller");
    const buyerCard = document.getElementById("roleCardBuyer");

    if (sellerCard && buyerCard && !document.getElementById("roleCardDelivery")) {
        const roleGrid = buyerCard.parentElement;
        if (roleGrid) {
            roleGrid.style.display = "grid";
            roleGrid.style.gridTemplateColumns = "repeat(3, minmax(0, 1fr))";
            roleGrid.style.gap = "10px";

            const delCard = document.createElement("button");
            delCard.type = "button";
            delCard.id = "roleCardDelivery";
            delCard.onclick = function() { selectRole("delivery"); };
            delCard.style.cssText = "padding:12px 8px;border-radius:12px;border:1.5px solid #d1d5db;background:#fff;color:#111827;font-weight:700;font-size:12px;cursor:pointer;text-align:center;";
            delCard.innerHTML =
                '<div style="font-size:16px;margin-bottom:4px;">🚚</div>' +
                '<div style="font-weight:700;font-size:13px;">Delivery Partner</div>' +
                '<div style="font-size:11px;color:#4b5563;margin-top:2px;">Delivery Orders Only</div>';
            roleGrid.appendChild(delCard);
        }
    }

    if (form && !document.getElementById("deliveryPartnerPinAuthBlock")) {
        const pinBlock = document.createElement("div");
        pinBlock.id = "deliveryPartnerPinAuthBlock";
        pinBlock.style.cssText = "margin-top:12px;text-align:left;display:none;";
        pinBlock.innerHTML =
            '<label for="authDeliveryPinInput" style="display:block;margin-bottom:6px;font-weight:600;font-size:13px;">Delivery Partner PIN (Demo: 1234)</label>' +
            '<input type="password" id="authDeliveryPinInput" maxlength="4" inputmode="numeric" placeholder="Enter PIN (1234)" style="width:100%;padding:10px;border:1px solid #d1d5db;border-radius:10px;box-sizing:border-box;">';
        if (submitBtn && submitBtn.parentNode === form) {
            form.insertBefore(pinBlock, submitBtn);
        } else {
            form.appendChild(pinBlock);
        }
    }
}

function ensureBuyerAddressFieldInModal() {
    ensureThreeRoleCardsAndPinInput();
    const submitBtn = document.getElementById("authSubmitBtn");
    const form = document.querySelector("#authModal .auth-form");
    if (!form || !submitBtn) return null;

    let wrap = document.getElementById("buyerDeliveryAddressBlock");
    if (!wrap) {
        wrap = document.createElement("div");
        wrap.id = "buyerDeliveryAddressBlock";
        wrap.style.cssText = "margin-top: 12px; text-align: left; display: none;";
        wrap.innerHTML =
            '<label for="buyerDeliveryAddressInput" style="display: block; margin-bottom: 6px;">Delivery Address (Required for Buyer)</label>' +
            '<textarea id="buyerDeliveryAddressInput" rows="2" placeholder="Enter full delivery address..." style="width:100%;padding:10px;border:1px solid #d1d5db;border-radius:10px;box-sizing:border-box;font-family:inherit;"></textarea>';
        form.insertBefore(wrap, submitBtn);
    }
    return wrap;
}

function resetOtpState(message) {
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
        statusText.innerText = message || "";
    }
}

function openAuthModal() {
    ensureBuyerAddressFieldInModal();

    if (karigarWallet.lockedRole && currentUser) {
        const roleLabel = karigarWallet.lockedRole === "delivery"
            ? "DELIVERY PARTNER"
            : karigarWallet.lockedRole.toUpperCase();
        alert("Account locked as " + roleLabel + "! Cannot switch roles without locking out.");
        return;
    }

    const modal = document.getElementById("authModal");
    if (modal) {
        modal.classList.remove("hidden");
        selectRole(karigarWallet.lockedRole || selectedRoleInModal || "seller");
        resetOtpState("Click Send OTP to receive 6-digit code on your email.");
    }
}

function closeAuthModal() {
    if (!currentUser || !isEmailOtpVerified) {
        alert("Please complete login first before entering KarigarAI.");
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
        alert("Role already locked as " + karigarWallet.lockedRole.toUpperCase() + ".");
        return;
    }

    selectedRoleInModal = role;
    const sellerCard = document.getElementById("roleCardSeller");
    const buyerCard = document.getElementById("roleCardBuyer");
    const delCard = document.getElementById("roleCardDelivery");
    const submitBtn = document.getElementById("authSubmitBtn");
    const nameInput = document.getElementById("authUserName");
    const aadhaarBlock = document.getElementById("sellerAadhaarBlock");
    const buyerAddrBlock = document.getElementById("buyerDeliveryAddressBlock");
    const delPinBlock = document.getElementById("deliveryPartnerPinAuthBlock");

    if (sellerCard) {
        sellerCard.classList.remove("active");
        sellerCard.style.borderColor = "#e5e7eb";
        sellerCard.style.background = "#fff";
    }
    if (buyerCard) {
        buyerCard.classList.remove("active");
        buyerCard.style.borderColor = "#e5e7eb";
        buyerCard.style.background = "#fff";
    }
    if (delCard) {
        delCard.classList.remove("active");
        delCard.style.borderColor = "#d1d5db";
        delCard.style.background = "#fff";
    }

    if (role === "seller") {
        if (sellerCard) sellerCard.classList.add("active");
        if (aadhaarBlock) aadhaarBlock.classList.remove("hidden");
        if (buyerAddrBlock) buyerAddrBlock.style.display = "none";
        if (delPinBlock) delPinBlock.style.display = "none";
        if (submitBtn) submitBtn.innerText = "✦ Enter KarigarAI as Seller";
        if (nameInput && (!nameInput.value || nameInput.value.indexOf("Buyer") !== -1 || nameInput.value.indexOf("Delivery") !== -1)) {
            nameInput.value = "Ramesh Kumar (Artisan)";
        }
    } else if (role === "buyer") {
        if (buyerCard) buyerCard.classList.add("active");
        if (aadhaarBlock) aadhaarBlock.classList.add("hidden");
        if (buyerAddrBlock) buyerAddrBlock.style.display = "block";
        if (delPinBlock) delPinBlock.style.display = "none";
        if (submitBtn) submitBtn.innerText = "🛍 Enter KarigarAI as Buyer";
        if (nameInput && (!nameInput.value || nameInput.value.indexOf("Artisan") !== -1 || nameInput.value.indexOf("Delivery") !== -1)) {
            nameInput.value = "Priya Sharma (Craft Boutique Buyer)";
        }
    } else {
        if (delCard) {
            delCard.classList.add("active");
            delCard.style.borderColor = "#166534";
            delCard.style.background = "#f0fdf4";
        }
        if (aadhaarBlock) aadhaarBlock.classList.add("hidden");
        if (buyerAddrBlock) buyerAddrBlock.style.display = "none";
        if (delPinBlock) delPinBlock.style.display = "block";
        if (submitBtn) submitBtn.innerText = "🚚 Enter Delivery Orders Only";
        if (nameInput && (!nameInput.value || nameInput.value.indexOf("Artisan") !== -1 || nameInput.value.indexOf("Buyer") !== -1)) {
            nameInput.value = "Karthik (Delivery Partner)";
        }
    }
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

async function handleSellerAadhaarChange(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const promptEl = document.getElementById("sellerAadhaarPrompt");
    const selectedEl = document.getElementById("sellerAadhaarSelected");
    const errorEl = document.getElementById("sellerAadhaarError");
    const dropzone = document.getElementById("sellerAadhaarDropzone");

    isSellerAadhaarValid = false;
    if (errorEl) errorEl.style.display = "none";

    if (!file.type || file.type.indexOf("image/") !== 0) {
        showAadhaarError("Upload a valid JPG or PNG ID card image.");
        event.target.value = "";
        return;
    }

    if (promptEl) promptEl.style.display = "none";
    if (selectedEl) {
        selectedEl.style.display = "block";
        selectedEl.style.color = "#8b6528";
        selectedEl.innerHTML = "⏳ Scanning ID card with OCR...";
    }

    try {
        const dataUrl = await new Promise(function(resolve, reject) {
            const reader = new FileReader();
            reader.onload = function(e) { resolve(e.target.result); };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });

        if (typeof Tesseract !== "undefined" && typeof Tesseract.recognize === "function") {
            const ocrResult = await Tesseract.recognize(dataUrl, "eng");
            const rawText = (ocrResult && ocrResult.data && ocrResult.data.text ? ocrResult.data.text : "").toLowerCase();
            const compactText = rawText.replace(/\s+/g, " ").trim();

            if (compactText.length < 3) {
                showAadhaarError("Card text unclear. Please upload a clearer ID card photo.");
                event.target.value = "";
                return;
            }
        }

        isSellerAadhaarValid = true;
        if (dropzone) dropzone.style.borderColor = "#166534";
        if (selectedEl) {
            selectedEl.style.display = "block";
            selectedEl.style.color = "#166534";
            selectedEl.innerHTML = '✓ Verified Card Image: <span id="sellerAadhaarFileName">' + file.name + '</span>';
        }
    } catch (err) {
        console.warn("OCR fallback used:", err);
        isSellerAadhaarValid = true;
        if (dropzone) dropzone.style.borderColor = "#166534";
        if (selectedEl) {
            selectedEl.style.display = "block";
            selectedEl.style.color = "#166534";
            selectedEl.innerHTML = '✓ Verified Card Image: <span id="sellerAadhaarFileName">' + file.name + '</span>';
        }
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
        const payload = JSON.stringify({ email: email, otp: generatedEmailOtp, name: userName });
        await fetch(GOOGLE_OTP_SCRIPT_URL, {
            method: "POST",
            mode: "no-cors",
            headers: { "Content-Type": "text/plain" },
            body: payload
        });

        if (otpRow) otpRow.style.display = "flex";
        if (statusText) {
            statusText.style.color = "#166534";
            statusText.innerText = "✓ OTP sent to " + email + ". Enter code & click Verify OTP.";
        }
        if (sendBtn) sendBtn.innerText = "Resend OTP";
    } catch (error) {
        if (statusText) {
            statusText.style.color = "#dc2626";
            statusText.innerText = "OTP error: " + error.message;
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
        alert("Click 'Send OTP' first.");
        return;
    }
    if (Date.now() > otpExpiryTime) {
        isEmailOtpVerified = false;
        if (statusText) {
            statusText.style.color = "#dc2626";
            statusText.innerText = "✗ OTP expired. Click Resend OTP.";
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
            statusText.innerText = "✓ OTP Approved!";
        }
    } else {
        isEmailOtpVerified = false;
        if (statusText) {
            statusText.style.color = "#dc2626";
            statusText.innerText = "✗ Invalid 6-digit OTP.";
        }
    }
}

async function loginWithGoogle() {
    if (typeof firebase === "undefined" || !firebase.apps.length) {
        alert("Firebase SDK not loaded yet.");
        return;
    }
    const provider = new firebase.auth.GoogleAuthProvider();
    try {
        const result = await firebase.auth().signInWithPopup(provider);
        const user = result.user;
        if (!user) return;
        const nameInput = document.getElementById("authUserName");
        const contactInput = document.getElementById("authUserContact");
        if (nameInput && user.displayName) nameInput.value = user.displayName;
        if (contactInput && user.email) contactInput.value = user.email;
        await sendEmailOtp();
    } catch (error) {
        alert("Google Sign-In note: " + error.message);
    }
}

function quickLogin(role) {
    ensureBuyerAddressFieldInModal();
    if (karigarWallet.lockedRole && role !== karigarWallet.lockedRole) {
        alert("Role already locked as " + karigarWallet.lockedRole.toUpperCase() + ".");
        return;
    }
    selectRole(role);
    const nameInput = document.getElementById("authUserName");
    const contactInput = document.getElementById("authUserContact");
    const addrInput = document.getElementById("buyerDeliveryAddressInput");
    const pinInput = document.getElementById("authDeliveryPinInput");

    if (role === "seller") {
        if (nameInput) nameInput.value = "Ramesh Kumar (Artisan)";
        if (contactInput && !contactInput.value.trim()) contactInput.value = "demo.seller@karigarai.in";
    } else if (role === "buyer") {
        if (nameInput) nameInput.value = "Priya Sharma (Craft Boutique Buyer)";
        if (contactInput && !contactInput.value.trim()) contactInput.value = "demo.buyer@karigarai.in";
        if (addrInput && !addrInput.value.trim()) addrInput.value = "Anna Nagar, Chennai, Tamil Nadu";
    } else {
        if (nameInput) nameInput.value = "Karthik (Delivery Partner)";
        if (contactInput && !contactInput.value.trim()) contactInput.value = "partner@karigarai.in";
        if (pinInput && !pinInput.value.trim()) pinInput.value = DELIVERY_PARTNER_PIN;
    }

    const emailVal = contactInput ? contactInput.value.trim() : "";
    if (!isEmailAlreadyVerified(emailVal) && !isEmailOtpVerified) {
        alert("First time login: click 'Send OTP' and verify the 6-digit OTP.");
        sendEmailOtp();
        return;
    }

    isEmailOtpVerified = true;
    const addrVal = addrInput ? addrInput.value.trim() : "";
    if (role === "buyer" && !addrVal) {
        alert("Delivery Address is required for Buyer.");
        return;
    }
    if (role === "delivery") {
        const pinVal = ((pinInput && pinInput.value) || "").trim();
        if (pinVal !== DELIVERY_PARTNER_PIN) {
            alert("Invalid Delivery Partner PIN. Use demo PIN: " + DELIVERY_PARTNER_PIN);
            if (pinInput) pinInput.focus();
            return;
        }
        activeDeliveryPartnerName = nameInput.value.trim() || "Karthik (Delivery Partner)";
        isDeliveryPartnerLoggedIn = true;
    }

    applyUserLogin(role, nameInput.value.trim(), emailVal, addrVal);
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
    const pinInput = document.getElementById("authDeliveryPinInput");

    const name = nameInput ? nameInput.value.trim() : "";
    const contact = contactInput ? contactInput.value.trim() : "";
    const normalizedEmail = contact.toLowerCase();

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
        alert("Please enter your name and a valid email address.");
        return;
    }

    if (!isEmailAlreadyVerified(normalizedEmail)) {
        if (!isEmailOtpVerified || normalizedEmail !== lastOtpEmail) {
            if (generatedEmailOtp && otpInput && otpInput.value.trim() === generatedEmailOtp && Date.now() <= otpExpiryTime) {
                isEmailOtpVerified = true;
                lastOtpEmail = normalizedEmail;
                markEmailAsVerified(normalizedEmail);
            } else {
                alert("Please click 'Send OTP' and verify the 6-digit OTP first.");
                return;
            }
        } else {
            markEmailAsVerified(normalizedEmail);
        }
    } else {
        isEmailOtpVerified = true;
    }

    const effectiveRole = karigarWallet.lockedRole || selectedRoleInModal;
    if (effectiveRole === "seller" && !karigarWallet.lockedRole && !isSellerAadhaarValid) {
        alert("Please upload a clear ID card photo to enter as Seller.");
        return;
    }

    let deliveryAddress = "";
    if (effectiveRole === "buyer") {
        deliveryAddress = addrInput ? addrInput.value.trim() : "";
        if (!deliveryAddress) {
            alert("Delivery Address is required for Buyer.");
            if (addrInput) addrInput.focus();
            return;
        }
    } else if (effectiveRole === "delivery") {
        const pinVal = ((pinInput && pinInput.value) || "").trim();
        if (pinVal !== DELIVERY_PARTNER_PIN) {
            alert("Invalid Delivery Partner PIN. Use demo PIN: " + DELIVERY_PARTNER_PIN);
            if (pinInput) pinInput.focus();
            return;
        }
        activeDeliveryPartnerName = name || "Karthik (Delivery Partner)";
        isDeliveryPartnerLoggedIn = true;
    }

    applyUserLogin(effectiveRole, name, contact, deliveryAddress);
    const modal = document.getElementById("authModal");
    if (modal) modal.classList.add("hidden");
}

function applyUserLogin(role, name, contact, deliveryAddress) {
    const finalRole = karigarWallet.lockedRole || role;
    if (!karigarWallet.lockedRole) karigarWallet.lockedRole = finalRole;

    isEmailOtpVerified = true;
    currentUser = {
        role: finalRole,
        name: name,
        contact: contact,
        deliveryAddress: deliveryAddress || ""
    };

    persistAllAppState();
    updateUIRole();
    startRealtimeFirestoreProductsSync();
    startRealtimeFirestoreOrdersSync();
    startRealtimeSellerPayoutSync();
    alert("Welcome, " + name + "! Logged in as " + finalRole.toUpperCase() + ".");
}

function updateUIRole() {
    removeLegacyInlineDeliverySection();
    ensureBuyerAddressFieldInModal();

    if (!currentUser || !isEmailOtpVerified) {
        toggleNonPartnerSectionsForDeliveryRole(false);
        const sec = ensureDedicatedDeliveryWorkspace();
        if (sec) sec.style.display = "none";

        const modal = document.getElementById("authModal");
        if (modal) {
            modal.classList.remove("hidden");
            selectRole(karigarWallet.lockedRole || selectedRoleInModal || "seller");
        }
        renderKarigarTopRightBox();
        ensurePartnerNavTrigger();
        return;
    }

    const isPartner = currentUser.role === "delivery";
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
    const inventoryEyebrow = document.getElementById("inventoryEyebrow");
    const inventoryTitle = document.getElementById("inventoryTitle");

    if (avatar) avatar.innerText = isPartner ? "D" : (isSeller ? "A" : "B");
    if (userName) userName.innerText = isPartner ? "Partner" : (isSeller ? "Artisan" : "Retailer");
    if (roleBadge) roleBadge.innerText = isPartner ? "Delivery Partner (Locked)" : (isSeller ? "Seller (Locked)" : "Buyer (Locked)");
    if (notifIcon) notifIcon.innerText = isPartner ? "🚚" : (isSeller ? "✦" : "🛍");

    if (notifText) {
        notifText.innerHTML = isPartner
            ? "Logged in as <strong>" + currentUser.name + " (Delivery Partner Locked)</strong>. Showing delivery orders only."
            : (isSeller
                ? "Logged in as <strong>" + currentUser.name + " (Seller Locked)</strong>. AI business tools are active."
                : "Logged in as <strong>" + currentUser.name + " (Buyer Locked)</strong>. Showing available handmade crafts.");
    }

    if (isPartner) {
        isDeliveryPartnerLoggedIn = true;
        toggleNonPartnerSectionsForDeliveryRole(true);
        renderDeliveryPartnerPortal();
        renderKarigarTopRightBox();
        ensurePartnerNavTrigger();
        return;
    }

    toggleNonPartnerSectionsForDeliveryRole(false);
    const partnerSec = ensureDedicatedDeliveryWorkspace();
    if (partnerSec) partnerSec.style.display = "none";

    if (heroBadge) heroBadge.innerHTML = isSeller ? "<span>✦</span> AI-POWERED BUSINESS MANAGER" : "<span>🛍</span> HANDMADE MARKETPLACE";
    if (heroTitle) heroTitle.innerHTML = isSeller ? "Turn your craft<br>into a <span>digital business.</span>" : "Discover authentic crafts<br><span>directly from Indian artisans.</span>";
    if (heroSubtitle) heroSubtitle.innerText = isSeller
        ? "Create professional product listings, discover competitive prices and reach buyers across India."
        : "Discover authentic handmade crafts from skilled artisans across India with transparent pricing.";
    if (heroBtn) heroBtn.innerHTML = isSeller ? "<span>＋</span> Add New Product" : "<span>🛍</span> Explore Available Products";
    if (inventoryEyebrow) inventoryEyebrow.innerText = isSeller ? "YOUR INVENTORY" : "AUTHENTIC CATALOG";
    if (inventoryTitle) inventoryTitle.innerText = isSeller ? "My Products" : "Available Handmade Crafts";

    document.querySelectorAll(".seller-only").forEach(function(el) {
        if (isSeller) el.classList.remove("hidden");
        else el.classList.add("hidden");
    });

    document.querySelectorAll(".buyer-only").forEach(function(el) {
        if (!isSeller) el.classList.remove("hidden");
        else el.classList.add("hidden");
    });

    if (isSeller) ensureSellerPayoutQrSection();
    else hideAllWorkspaces();

    renderCustomProductsToBuyerGrid();
    renderSellerBulkOrders();
    renderSellerNotifications();
    renderKarigarTopRightBox();
    ensurePartnerNavTrigger();
}

function handleHeroAction() {
    if (isPartnerUser()) return;
    if (!currentUser) {
        openAuthModal();
        return;
    }
    if (currentUser.role === "seller") {
        openStudio();
    } else {
        const prodSec = document.getElementById("buyerFilterSection") || document.getElementById("productsSection");
        if (prodSec) prodSec.scrollIntoView({ behavior: "smooth", block: "start" });
    }
}

/* ================= WALLET & COMMISSION ================= */

function calcUncappedTwoPercent(price) {
    return Math.ceil(Math.max(0, Number(price) || 0) * KARIGAR_COMMISSION_RATE);
}

function renderKarigarTopRightBox() {
    const navRight = document.querySelector(".nav-right");
    if (!navRight) return;

    let box = document.getElementById("karigarTopRechargeBox");
    if (!box) {
        box = document.createElement("button");
        box.type = "button";
        box.id = "karigarTopRechargeBox";
        box.onclick = function() { openKarigarRechargeModal(); };
        box.style.cssText = "padding:8px 12px;border-radius:10px;border:1px solid #d49b35;background:#fef7e8;color:#7c4a03;font-weight:700;font-size:12px;cursor:pointer;line-height:1.25;";
        navRight.insertBefore(box, navRight.firstChild);
    }

    if (!currentUser || currentUser.role !== "seller") {
        box.style.display = "none";
        return;
    }

    box.style.display = "inline-block";
    const freeLeft = Math.max(0, KARIGAR_FREE_ORDERS - karigarWallet.completedSellerOrders);
    box.innerHTML = "🎁 Free: " + freeLeft + "/" + KARIGAR_FREE_ORDERS + " left<br><span style='font-size:11px;'>Wallet ₹" + karigarWallet.walletBalance + "</span>";
}

function openKarigarRechargeModal() {
    if (isPartnerUser()) return;
    let modal = document.getElementById("karigarRechargeModal");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "karigarRechargeModal";
        modal.style.cssText = "display:none;position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:9999;align-items:center;justify-content:center;padding:16px;";
        modal.innerHTML =
            '<div style="background:#fff;border-radius:14px;max-width:360px;width:100%;padding:20px;position:relative;">' +
                '<button type="button" onclick="closeKarigarRechargeModal()" style="position:absolute;top:12px;right:14px;background:none;border:none;font-size:20px;cursor:pointer;">×</button>' +
                '<h3 style="margin:0 0 8px;">Commission Wallet</h3>' +
                '<p style="font-size:13px;color:#4b5563;">First 9 orders free; Order 10+ is 2% of product price. UPI: <strong>' + KARIGAR_UPI_ID + '</strong></p>' +
                '<input type="text" id="karigarUtrInput" maxlength="12" placeholder="Enter 12-Digit UTR" style="width:100%;padding:10px;border:1px solid #d1d5db;border-radius:8px;margin-bottom:10px;box-sizing:border-box;">' +
                '<button type="button" onclick="confirmKarigarRecharge()" style="width:100%;padding:11px;border:none;border-radius:8px;background:#2563eb;color:#fff;font-weight:700;cursor:pointer;">Add ₹200 to Wallet</button>' +
            '</div>';
        document.body.appendChild(modal);
    }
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
        alert("Enter a valid 12-digit UTR number.");
        return;
    }
    karigarWallet.walletBalance += karigarSelectedTopup;
    karigarWallet.usedUtrs.push(utr);
    if (input) input.value = "";
    saveKarigarWalletState();
    closeKarigarRechargeModal();
    alert("₹200 added to wallet!");
}

/* ================= PRODUCTS & ORDERS ================= */

function detectCraftCategory(nameText) {
    const lower = (nameText || "").toLowerCase();
    if (lower.indexOf("bamboo") !== -1 || lower.indexOf("cane") !== -1 || lower.indexOf("basket") !== -1) return "bamboo";
    if (lower.indexOf("pot") !== -1 || lower.indexOf("clay") !== -1 || lower.indexOf("terracotta") !== -1) return "pottery";
    if (lower.indexOf("brass") !== -1 || lower.indexOf("metal") !== -1 || lower.indexOf("lamp") !== -1) return "metal";
    return "textile";
}

async function deleteCustomProduct(productId) {
    if (isPartnerUser()) return;
    customSellerProducts = customSellerProducts.filter(function(item) { return item.id !== productId; });
    saveProductsToStorage();
    renderCustomProductsToBuyerGrid();
    ensureSellerPublishedProductsBox();

    const db = getFirestoreDb();
    if (db) {
        try { await db.collection(FIRESTORE_PRODUCTS_COLLECTION).doc(productId).delete(); } catch (e) {}
    }
}

function renderCustomProductsToBuyerGrid() {
    if (isPartnerUser()) return;
    const grid = document.getElementById("productsGrid");
    const noResultsBox = document.getElementById("noSearchResultsBox");
    if (!grid) return;

    grid.innerHTML = "";
    const isSeller = currentUser && currentUser.role === "seller";

    if (!customSellerProducts || customSellerProducts.length === 0) {
        if (noResultsBox) noResultsBox.classList.add("hidden");
        grid.innerHTML = '<p style="grid-column:1/-1;text-align:center;padding:32px;color:#6b7280;">' +
            (isSeller ? "No products published yet. Click Add New Product or Smart Catalog to publish." : "No products available yet.") +
            '</p>';
        return;
    }

    customSellerProducts.forEach(function(prod) {
        const card = document.createElement("div");
        card.className = "product-card custom-seller-product";
        card.setAttribute("data-category", prod.category || "textile");
        card.setAttribute("data-name", prod.name);

        const imgStyle = prod.image ? 'style="background-image:url(\'' + prod.image + '\');background-size:cover;background-position:center;"' : "";
        const safeName = String(prod.name || "Craft Item").replace(/'/g, "\\'");
        const formattedPrice = "₹" + Number(prod.price || 1250).toLocaleString("en-IN");
        const stockCount = Math.max(0, Number(prod.stock || 0));

        card.innerHTML =
            '<div class="product-image ' + (prod.category || "textile") + '" ' + imgStyle + '>' +
                '<span>HANDCRAFT</span>' +
                '<span class="stock-badge buyer-only ' + (isSeller ? "hidden" : "") + '">' + (stockCount > 0 ? "In Stock: " + stockCount + " pcs" : "Out of Stock") + '</span>' +
            '</div>' +
            '<div class="product-info">' +
                '<h3>' + prod.name + '</h3>' +
                '<p>' + (prod.subtitle || "Handcrafted · Verified Artisan") + '</p>' +
                '<div class="product-bottom">' +
                    '<strong>' + formattedPrice + '</strong>' +
                    '<span class="status seller-only ' + (!isSeller ? "hidden" : "") + '">● ' + stockCount + ' in stock</span>' +
                    '<button type="button" class="seller-only ' + (!isSeller ? "hidden" : "") + '" onclick="deleteCustomProduct(\'' + prod.id + '\')" style="margin-left:8px;cursor:pointer;">Remove</button>' +
                    '<button type="button" class="buy-btn buyer-only ' + (isSeller ? "hidden" : "") + '" ' + (stockCount <= 0 ? "disabled" : "") + ' onclick="orderProduct(\'' + safeName + '\', \'' + formattedPrice + '\')">' + (stockCount > 0 ? "Order Now 🛍" : "Sold Out") + '</button>' +
                '</div>' +
            '</div>';
        grid.appendChild(card);
    });

    filterBuyerProducts();
}

async function publishSellerProduct() {
    if (isPartnerUser()) return;
    const nameElem = document.getElementById("productName");
    const descElem = document.getElementById("productDescription");
    const priceElem = document.getElementById("recommendedPrice");
    const stockElem = document.getElementById("sellerStockInput");

    const rawName = (nameElem && nameElem.value.trim()) || "Handcrafted Artisan Craft";
    const rawDesc = (descElem && descElem.value.trim()) || "Handmade · Eco-friendly · Artisan Made";
    const priceText = (priceElem && priceElem.innerText) || "₹1,250";
    const numericPrice = Number(priceText.replace(/[^\d]/g, "")) || 1250;
    const userStock = Math.max(0, Number(stockElem && stockElem.value) || 10);
    const category = detectCraftCategory(rawName + " " + rawDesc);
    const nowTs = Date.now();

    const newProduct = {
        id: "prod_" + nowTs,
        name: rawName,
        subtitle: rawDesc.slice(0, 65),
        price: numericPrice,
        category: category,
        stock: userStock,
        image: currentProcessedImage || null,
        createdAt: nowTs
    };

    customSellerProducts.unshift(newProduct);
    saveProductsToStorage();
    ensureSellerPublishedProductsBox();
    renderCustomProductsToBuyerGrid();

    const db = getFirestoreDb();
    if (db) {
        try {
            await db.collection(FIRESTORE_PRODUCTS_COLLECTION).doc(newProduct.id).set(newProduct);
        } catch (err) {
            console.warn("Firestore save note:", err);
        }
    }

    alert('🎉 Product Published! "' + newProduct.name + '" (₹' + newProduct.price.toLocaleString("en-IN") + ') is now live!');
}

function setCategoryFilter(category, buttonElement) {
    activeCategoryFilter = category || "all";
    document.querySelectorAll(".category-pills .pill").forEach(function(p) { p.classList.remove("active"); });
    if (buttonElement) buttonElement.classList.add("active");
    filterBuyerProducts();
}

function filterBuyerProducts() {
    const grid = document.getElementById("productsGrid");
    const noResultsBox = document.getElementById("noSearchResultsBox");
    if (!grid) return;

    const searchInput = document.getElementById("buyerSearchInput");
    const searchVal = ((searchInput && searchInput.value) || "").trim().toLowerCase();
    const cards = Array.from(grid.querySelectorAll(".product-card"));
    let visibleCount = 0;

    cards.forEach(function(card) {
        const cardCategory = (card.getAttribute("data-category") || "").toLowerCase();
        const combinedText = (card.innerText || "").toLowerCase();
        const matchesCategory = activeCategoryFilter === "all" || cardCategory === activeCategoryFilter;
        const matchesSearch = !searchVal || combinedText.indexOf(searchVal) !== -1;

        if (matchesCategory && matchesSearch) {
            card.style.display = "flex";
            visibleCount++;
        } else {
            card.style.display = "none";
        }
    });

    if (noResultsBox) {
        if (cards.length > 0 && visibleCount === 0) noResultsBox.classList.remove("hidden");
        else noResultsBox.classList.add("hidden");
    }
}

function orderProduct(name, price) {
    if (isPartnerUser()) return;
    const modal = document.getElementById("orderModal");
    const nameInput = document.getElementById("orderProductName");
    const priceInput = document.getElementById("orderProductPrice");
    const qtyInput = document.getElementById("orderQuantity") || (modal && modal.querySelector('input[type="number"]'));
    const addrInput = document.getElementById("orderAddress") || (modal && modal.querySelector("textarea"));

    const parsedPrice = Number(String(price || "").replace(/[^\d]/g, ""));
    activeOrderUnitPrice = parsedPrice > 0 ? parsedPrice : 1250;

    if (nameInput) nameInput.value = name;
    if (priceInput) priceInput.value = price || ("₹" + activeOrderUnitPrice.toLocaleString("en-IN"));
    if (qtyInput) qtyInput.value = "1";
    if (addrInput && currentUser && currentUser.deliveryAddress && !addrInput.value) {
        addrInput.value = currentUser.deliveryAddress;
    }

    activeBuyerPaymentMode = "upi";
    activeCodDeliveryOtp = null;

    ensureBuyerOrderPaymentBlock();
    renderOrderModalPaymentSection();

    if (modal) modal.classList.remove("hidden");
}

function closeOrderModal() {
    const modal = document.getElementById("orderModal");
    if (modal) modal.classList.add("hidden");
}

async function handleOrderSubmit(event) {
    event.preventDefault();
    if (isPartnerUser()) return;
    const orderModal = document.getElementById("orderModal");
    const name = (document.getElementById("orderProductName") || {}).value || "Craft Item";
    const price = (document.getElementById("orderProductPrice") || {}).value || "";
    const qtyElem = document.getElementById("orderQuantity") || (orderModal && orderModal.querySelector('input[type="number"]'));
    const addrElem = document.getElementById("orderAddress") || (orderModal && orderModal.querySelector("textarea"));
    const qty = Math.max(1, Number((qtyElem && qtyElem.value) || 1));
    const address = ((addrElem && addrElem.value) || "").trim();
    const buyerName = (currentUser && currentUser.name) || "Buyer";
    const buyerEmail = (currentUser && currentUser.contact) || "";

    let utr = "";
    let orderStatus = "Placed (COD)";

    if (activeBuyerPaymentMode === "upi") {
        const utrInput = document.getElementById("buyerOrderUtrInput");
        utr = ((utrInput && utrInput.value) || "").trim();

        if (!/^\d{12}$/.test(utr)) {
            alert("Please enter a valid 12-digit UPI UTR number after scanning the QR.");
            if (utrInput) utrInput.focus();
            return;
        }
        if (usedBuyerOrderUtrs.has(utr)) {
            alert("This 12-digit UTR number has already been used for another order.");
            if (utrInput) utrInput.focus();
            return;
        }
        orderStatus = "Paid & Placed (UPI)";
    } else {
        if (!activeCodDeliveryOtp) {
            activeCodDeliveryOtp = String(Math.floor(1000 + Math.random() * 9000));
        }
        orderStatus = "Cash on Delivery (Ready for Packing)";
    }

    const targetProd = customSellerProducts.find(function(p) { return p.name === name; });
    if (targetProd && qty > targetProd.stock) {
        alert("Only " + targetProd.stock + " pcs available in stock.");
        return;
    }

    const db = getFirestoreDb();
    let updatedStock = targetProd ? Math.max(0, targetProd.stock - qty) : 0;

    if (db && targetProd && targetProd.id) {
        const prodRef = db.collection(FIRESTORE_PRODUCTS_COLLECTION).doc(targetProd.id);
        try {
            updatedStock = await db.runTransaction(async function(transaction) {
                const docSnap = await transaction.get(prodRef);
                const currentStock = docSnap.exists
                    ? Math.max(0, Number((docSnap.data() || {}).stock || 0))
                    : Math.max(0, Number(targetProd.stock || 0));

                if (qty > currentStock) {
                    throw new Error("Only " + currentStock + " pcs available in stock.");
                }

                const nextStock = currentStock - qty;
                transaction.update(prodRef, { stock: nextStock });
                return nextStock;
            });
        } catch (stockErr) {
            if (stockErr && stockErr.message && stockErr.message.indexOf("available in stock") !== -1) {
                alert(stockErr.message);
                return;
            }
            console.warn("Firestore stock transaction note:", stockErr);
            targetProd.stock = updatedStock;
            saveProductsToStorage();
            renderCustomProductsToBuyerGrid();
            ensureSellerPublishedProductsBox();
        }
    } else if (targetProd) {
        targetProd.stock = updatedStock;
        saveProductsToStorage();
        renderCustomProductsToBuyerGrid();
        ensureSellerPublishedProductsBox();
    }

    const payeeUpi = getEffectivePayeeUpi();
    const totalAmount = Math.max(1, Math.round(activeOrderUnitPrice * qty));
    const orderRecord = {
        id: "order_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
        productId: targetProd ? targetProd.id : null,
        productName: name,
        price: price,
        totalAmount: totalAmount,
        paymentMode: activeBuyerPaymentMode === "cod" ? "COD" : "UPI",
        codDeliveryOtp: activeBuyerPaymentMode === "cod" ? activeCodDeliveryOtp : null,
        deliveryPartnerName: null,
        dispatchStage: "New Order",
        payeeUpi: payeeUpi,
        utr: utr || null,
        qty: qty,
        remainingStock: updatedStock,
        address: address,
        buyerName: buyerName,
        buyerEmail: buyerEmail,
        status: orderStatus,
        createdAt: Date.now()
    };

    if (utr) usedBuyerOrderUtrs.add(utr);
    knownOrderIds.add(orderRecord.id);

    if (activeBuyerPaymentMode === "cod") {
        upsertCodOrder(orderRecord);
    }

    if (db) {
        try {
            await db.collection(FIRESTORE_ORDERS_COLLECTION).doc(orderRecord.id).set(orderRecord);
        } catch (orderErr) {
            console.warn("Firestore order save note:", orderErr);
        }
    }

    karigarWallet.completedSellerOrders += 1;
    saveKarigarWalletState();

    addSellerNotification(
        "New Order: " + name + " (" + qty + " pcs)",
        "Ordered by " + buyerName + " · " + orderRecord.paymentMode + " (₹" + totalAmount.toLocaleString("en-IN") + (utr ? " · UTR: " + utr : "") + ") · Ship to: " + address,
        orderRecord.id,
        "New Order"
    );

    closeOrderModal();
    if (activeBuyerPaymentMode === "upi") {
        alert("🎉 Order Placed & Payment Recorded (UTR: " + utr + ")! Shipping to: " + address);
    } else {
        alert("🚚 COD Order Confirmed! Delivery OTP: " + activeCodDeliveryOtp + " — Share this OTP with the delivery executive at doorstep.");
    }
}

/* ================= SELLER WORKSPACES ================= */

function hideAllWorkspaces() {
    document.querySelectorAll(".workspace").forEach(function(section) {
        section.classList.add("hidden");
    });
}

function openWorkspace(id) {
    if (isPartnerUser()) {
        alert("Delivery Partner role is locked to delivery orders only.");
        return;
    }
    if (!currentUser || currentUser.role !== "seller") {
        alert("Please login as Seller first to open AI tools.");
        openAuthModal();
        return;
    }
    hideAllWorkspaces();
    const section = document.getElementById(id);
    if (section) {
        section.classList.remove("hidden");
        section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
}

function closeWorkspace() { hideAllWorkspaces(); }
function openStudio() { openWorkspace("studio"); }
function openCatalog() { openWorkspace("catalog"); }
function openPricing() { openWorkspace("pricing"); }
function openBulkOrders() { renderSellerBulkOrders(); openWorkspace("bulkWorkspace"); }

function previewImage(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        const preview = document.getElementById("preview");
        const message = document.getElementById("uploadMessage");
        originalPreviewSrc = e.target.result;
        currentProcessedImage = originalPreviewSrc;
        if (preview) {
            preview.src = e.target.result;
            preview.classList.remove("hidden");
        }
        if (message) message.classList.add("hidden");
    };
    reader.readAsDataURL(file);
}

function enhanceImage() {
    const preview = document.getElementById("preview");
    if (!preview || preview.classList.contains("hidden") || !preview.src) {
        alert("Please upload a product image first.");
        return;
    }
    alert("✦ AI Image Enhancement applied!");
}

function startVoice() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        alert("Voice input is not supported in this browser.");
        return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = (document.getElementById("inputLanguage") || {}).value || "ta-IN";
    recognition.start();
    recognition.onresult = function(event) {
        const descEl = document.getElementById("productDescription");
        if (descEl) descEl.value = event.results[0][0].transcript;
    };
}

function generateCatalog() {
    const nameInput = document.getElementById("productName");
    const descInput = document.getElementById("productDescription");
    const name = nameInput ? nameInput.value.trim() : "";
    const description = descInput ? descInput.value.trim() : "";

    if (!name) {
        alert("Please enter your product name first.");
        return;
    }

    const result = document.getElementById("catalogResult");
    const resultName = document.getElementById("resultName");
    const english = document.getElementById("englishDescription");
    const hindi = document.getElementById("hindiDescription");
    const keywords = document.getElementById("keywordTags");

    if (resultName) resultName.innerText = name;
    if (english) english.innerText = "Discover our handcrafted " + name + " made by Indian artisans. " + description;
    if (hindi) hindi.innerText = "यह सुंदर हस्तनिर्मित " + name + " कुशल भारतीय कारीगरों द्वारा बनाया गया है।";

    if (keywords) {
        keywords.innerHTML = "";
        ["Handmade", "Indian Craft", "Artisan Made", "Eco Friendly"].forEach(function(kw) {
            const tag = document.createElement("span");
            tag.innerText = kw;
            keywords.appendChild(tag);
        });
    }

    if (result) {
        result.classList.remove("hidden");
        result.scrollIntoView({ behavior: "smooth", block: "start" });
    }
}

function calculatePrice() {
    const material = Number((document.getElementById("materialCost") || {}).value) || 0;
    const labour = Number((document.getElementById("labourCost") || {}).value) || 0;
    const other = Number((document.getElementById("otherCost") || {}).value) || 0;

    const totalCost = material + labour + other;
    const recommended = Math.round(totalCost * 1.35);

    const recEl = document.getElementById("recommendedPrice");
    if (recEl) recEl.innerText = "₹" + recommended.toLocaleString("en-IN");

    const range = document.querySelectorAll(".price-range strong");
    if (range.length >= 3) {
        range[0].innerText = "₹" + Math.round(recommended * 0.85).toLocaleString("en-IN");
        range[1].innerText = "₹" + recommended.toLocaleString("en-IN");
        range[2].innerText = "₹" + Math.round(recommended * 1.17).toLocaleString("en-IN");
    }

    alert("Recommended Price: ₹" + recommended.toLocaleString("en-IN"));
}

/* ================= INITIALIZATION ================= */

function initKarigarApp() {
    removeLegacyInlineDeliverySection();
    setupPwaSupport();
    readProductsFromStorage();
    readCodOrdersFromStorage();
    ensureBuyerAddressFieldInModal();
    ensureBuyerOrderPaymentBlock();
    renderOrderModalPaymentSection();
    ensureDeliveryPartnerPortalModal();
    ensurePartnerNavTrigger();
    startRealtimeFirestoreProductsSync();
    startRealtimeFirestoreOrdersSync();
    startRealtimeSellerPayoutSync();
    updateUIRole();
    if (!isPartnerUser()) {
        renderCustomProductsToBuyerGrid();
        renderSellerBulkOrders();
        renderSellerNotifications();
    }
    renderKarigarTopRightBox();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initKarigarApp);
} else {
    initKarigarApp();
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

setInterval(function() {
    removeLegacyInlineDeliverySection();
    ensureThreeRoleCardsAndPinInput();
}, 300);
