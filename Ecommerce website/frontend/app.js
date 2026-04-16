const API_BASE = '/api';

// --- State Management ---
const state = {
    user: JSON.parse(localStorage.getItem('user')) || null,
    token: localStorage.getItem('token') || null,
    cart: null,
    categories: [],
    products: [],
    currentPage: 'home',
    currentCategory: null,
    searchQuery: '',
    sortOrder: '-created_at',
    minPrice: null,
    maxPrice: null,
    minRating: 0
};

// --- Core Helper Functions ---
async function apiFetch(path, options = {}) {
    const url = `${API_BASE}${path}`;
    const headers = {
        'Content-Type': 'application/json',
        ...options.headers
    };

    if (state.token) {
        headers['Authorization'] = `Token ${state.token}`;
    }

    try {
        const response = await fetch(url, { ...options, headers });
        if (response.status === 204) return null;
        
        const data = await response.json();
        if (!response.ok) {
            // Handle DRF validation or generic errors
            let errorMessage = data.detail || data.error || 'Something went wrong';
            if (typeof data === 'object' && !data.detail && !data.error) {
                errorMessage = Object.entries(data)
                    .map(([key, val]) => `${key}: ${Array.isArray(val) ? val.join(' ') : val}`)
                    .join(' | ');
            }
            throw new Error(errorMessage);
        }
        return data;
    } catch (err) {
        showToast(err.message, 'error');
        throw err;
    }
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.classList.remove('hidden', 'hiding');
    setTimeout(() => {
        toast.classList.add('hiding');
        setTimeout(() => toast.classList.add('hidden'), 300);
    }, 3000);
}

function updateAuthUI() {
    const greeting = document.getElementById('user-greeting');
    const authNavItem = document.getElementById('auth-nav-item');
    const logoutBtn = document.getElementById('logout-btn-header');

    if (state.user) {
        greeting.textContent = `Hello, ${state.user.first_name || state.user.username}`;
        if (authNavItem) authNavItem.onclick = () => navigate('profile');
        if (logoutBtn) logoutBtn.classList.remove('hidden');
        fetchCart();
    } else {
        greeting.textContent = 'Hello, sign in';
        if (authNavItem) authNavItem.onclick = () => navigate('login');
        if (logoutBtn) logoutBtn.classList.add('hidden');
        document.getElementById('cart-badge').textContent = '0';
    }
}

// --- Routing ---
function navigate(page, data = null) {
    // Hide all pages
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    
    // Show target page
    const targetPage = document.getElementById(`page-${page}`);
    if (targetPage) {
        targetPage.classList.add('active');
        state.currentPage = page;
        window.scrollTo(0, 0);
        
        // Reset dashboard view if going back to profile
        if (page === 'profile') hideProfileSection();
    }

    // Page-specific initialization
    if (page === 'home') loadProducts();
    if (page === 'product') renderProductDetail(data);
    if (page === 'cart') renderCart();
    if (page === 'checkout') renderCheckout();
    if (page === 'orders') loadOrders();
    if (page === 'profile') loadProfile();
}

// --- Auth Operations ---
async function handleLogin(e) {
    if (e) e.preventDefault();
    const formData = new FormData(document.getElementById('login-form'));
    const body = Object.fromEntries(formData.entries());

    try {
        const data = await apiFetch('/accounts/login/', {
            method: 'POST',
            body: JSON.stringify(body)
        });
        state.token = data.token;
        state.user = data.user;
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        updateAuthUI();
        navigate('home');
        showToast('Successfully signed in', 'success');
    } catch (err) {
        console.error('Login failed', err);
    }
}

async function handleRegister(e) {
    if (e) e.preventDefault();
    const formData = new FormData(document.getElementById('register-form'));
    const body = Object.fromEntries(formData.entries());

    if (body.password !== body.password_confirm) {
        showToast('Passwords do not match', 'error');
        return;
    }

    try {
        const data = await apiFetch('/accounts/register/', {
            method: 'POST',
            body: JSON.stringify(body)
        });
        state.token = data.token;
        state.user = data.user;
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        updateAuthUI();
        navigate('home');
        showToast('Account created successfully', 'success');
    } catch (err) {
        console.error('Registration failed', err);
    }
}

function handleLogout() {
    state.token = null;
    state.user = null;
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    updateAuthUI();
    navigate('home');
    showToast('Signed out successfully', 'success');
}

// --- Store Operations ---
function renderSkeletonGrid() {
    const grid = document.getElementById('product-grid');
    grid.innerHTML = Array(6).fill(0).map((_, i) => `
        <div class="product-card" style="animation-delay: ${i * 0.05}s">
            <div class="skeleton skeleton-image"></div>
            <div class="skeleton skeleton-title"></div>
            <div class="skeleton skeleton-text" style="width: 40%"></div>
            <div class="skeleton skeleton-text" style="width: 60%"></div>
        </div>
    `).join('');
}

async function loadFeaturedProducts() {
    try {
        const data = await apiFetch('/store/products/?is_featured=true&page_size=6');
        const featured = data.results;
        const grid = document.getElementById('featured-grid');
        
        if (featured.length === 0) {
            grid.innerHTML = '<div class="empty-state">No featured products yet.</div>';
            return;
        }
        
        grid.innerHTML = featured.map(p => createProductCard(p)).join('');
        attachProductClickHandlers(grid);
    } catch (err) {}
}

function createProductCard(p) {
    return `
        <div class="product-card" data-slug="${p.slug}">
            <img src="${p.image || p.image_url || 'https://via.placeholder.com/300'}" alt="${p.name}">
            <div class="product-info">
                <h3 class="product-name">${p.name}</h3>
                <div class="rating-stars">
                    ${'★'.repeat(Math.round(p.avg_rating || 0))}${'☆'.repeat(5 - Math.round(p.avg_rating || 0))}
                    <span style="color: var(--link); font-size: 12px; margin-left: 4px;">${p.reviews ? p.reviews.length : 0}</span>
                </div>
                <p class="product-price">
                    <span>₹</span>${Math.floor(p.price * 83)}<span style="font-size: 11px;">${((p.price * 83) % 1).toFixed(2).substring(1)}</span>
                </p>
                ${p.compare_price ? `
                    <p class="product-mrp">M.R.P: ₹${Math.floor(p.compare_price * 83)}</p>
                    <p class="product-discount">${p.discount_percent}% off</p>
                ` : ''}
                <p class="delivery-info">FREE Delivery by ShopVault</p>
                <button class="btn-primary" style="margin-top: 10px; width: 100%;" onclick="event.stopPropagation(); addToCart(${p.id}, 1)">Add to Cart</button>
            </div>
        </div>
    `;
}

function attachProductClickHandlers(container) {
    container.querySelectorAll('.product-card').forEach(card => {
        card.onclick = () => {
            const slug = card.dataset.slug;
            const product = state.products.find(pr => pr.slug === slug);
            if (product) navigate('product', product);
        };
    });
}

async function loadCategories() {
    try {
        const data = await apiFetch('/store/categories/');
        state.categories = data.results;
        const container = document.getElementById('category-filters');
        
        container.innerHTML = state.categories.map(cat => `
            <label class="category-filter">
                <input type="checkbox" value="${cat.slug}" onchange="applyCategoryFilter()">
                <span>${cat.name}</span>
                <span style="color: var(--text-secondary); font-size: 12px;">(${cat.product_count})</span>
            </label>
        `).join('');
    } catch (err) {}
}

function applyCategoryFilter() {
    const checkboxes = document.querySelectorAll('#category-filters input[type="checkbox"]:checked');
    const selected = Array.from(checkboxes).map(cb => cb.value);
    
    if (selected.length === 0) {
        state.currentCategory = null;
        document.getElementById('products-heading').textContent = 'All Products';
    } else {
        state.currentCategory = selected[0]; // For now, single category
        const cat = state.categories.find(c => c.slug === selected[0]);
        document.getElementById('products-heading').textContent = cat ? cat.name : 'Products';
    }
    loadProducts();
}

function applyPriceFilter() {
    state.minPrice = document.getElementById('min-price').value;
    state.maxPrice = document.getElementById('max-price').value;
    loadProducts();
}

function applyRatingFilter() {
    const selected = document.querySelector('input[name="rating"]:checked');
    state.minRating = selected ? selected.value : 0;
    loadProducts();
}

function clearFilters() {
    document.getElementById('min-price').value = '';
    document.getElementById('max-price').value = '';
    document.querySelectorAll('#category-filters input[type="checkbox"]').forEach(cb => cb.checked = false);
    document.querySelectorAll('input[name="rating"]').forEach(r => r.checked = false);
    state.currentCategory = null;
    state.minPrice = null;
    state.maxPrice = null;
    state.minRating = 0;
    state.searchQuery = '';
    document.getElementById('products-heading').textContent = 'All Products';
    document.getElementById('search-input').value = '';
    loadProducts();
}

async function loadProducts() {
    let url = `/store/products/?ordering=${state.sortOrder}`;
    if (state.currentCategory) url += `&category__slug=${state.currentCategory}`;
    if (state.searchQuery) url += `&search=${state.searchQuery}`;
    if (state.minPrice) url += `&price__gte=${state.minPrice}`;
    if (state.maxPrice) url += `&price__lte=${state.maxPrice}`;

    // Show skeleton loading
    renderSkeletonGrid();

    try {
        const data = await apiFetch(url);
        state.products = data.results;
        
        // Client-side rating filter
        if (state.minRating > 0) {
            state.products = state.products.filter(p => (p.avg_rating || 0) >= state.minRating);
        }
        
        renderProductGrid();
        
        // Update results count
        const count = state.products.length;
        document.getElementById('results-count').textContent = 
            count === 0 ? 'No products found' : `Showing ${count} product${count !== 1 ? 's' : ''}`;
    } catch (err) {
        const grid = document.getElementById('product-grid');
        grid.innerHTML = '<div class="empty-state">Failed to load products. Please try again.</div>';
    }
}

function renderProductGrid() {
    const grid = document.getElementById('product-grid');
    if (!grid) return;

    if (state.products.length === 0) {
        grid.innerHTML = '<div class="empty-state">No products found matching your filters.</div>';
        return;
    }

    grid.innerHTML = state.products.map(p => createProductCard(p)).join('');
    attachProductClickHandlers(grid);
}

function renderProductDetail(product) {
    const container = document.getElementById('product-detail-content');
    if (!container || !product) return;

    container.innerHTML = `
        <div class="dashboard-grid" style="grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 20px;">
            <div class="card-padding" style="text-align: center;">
                <img src="${product.image || product.image_url || 'https://via.placeholder.com/600'}" style="max-width: 100%; height: auto; max-height: 500px;">
            </div>
            <div class="card-padding">
                <h1 style="font-size: 24px; margin-bottom: 10px;">${product.name}</h1>
                <div class="rating-stars" style="margin-bottom: 20px;">
                    ${'★'.repeat(Math.round(product.avg_rating || 4))}
                    <span style="color: var(--link); font-size: 14px;">${product.reviews ? product.reviews.length : 0} ratings</span>
                </div>
                <hr>
                <div style="margin: 20px 0;">
                    <p class="product-price" style="font-size: 28px;"><span style="font-size: 20px;">₹</span>${Math.floor(product.price * 83)}<span style="font-size: 14px;">${((product.price * 83) % 1).toFixed(2).substring(1)}</span></p>
                    ${product.compare_price ? `<p class="product-mrp">M.R.P.: ₹${Math.floor(product.compare_price * 83)} <span style="color: #26a541; font-weight: 500;">${product.discount_percent}% off</span></p>` : ''}
                </div>
                <p style="margin-bottom: 20px;">${product.description}</p>
                <button class="btn-orange btn-full" onclick="addToCart(${product.id}, 1)">Add to Cart</button>
            </div>
        </div>
    `;
}

// --- Cart ---
async function fetchCart() {
    if (!state.token) return;
    try {
        const cart = await apiFetch('/store/cart/');
        state.cart = cart;
        const badge = document.getElementById('cart-badge');
        const oldCount = parseInt(badge.textContent) || 0;
        badge.textContent = cart.item_count;
        
        // Add pulse animation if count increased
        if (cart.item_count > oldCount) {
            badge.classList.add('updated');
            setTimeout(() => badge.classList.remove('updated'), 300);
        }
    } catch (err) {}
}

async function addToCart(productId, quantity) {
    if (!state.token) {
        navigate('login');
        showToast('Please sign in to buy', 'info');
        return;
    }
    try {
        await apiFetch('/store/cart/', {
            method: 'POST',
            body: JSON.stringify({ product_id: productId, quantity })
        });
        fetchCart();
        showToast('Added to cart', 'success');
    } catch (err) {}
}

async function renderCart() {
    const container = document.getElementById('cart-content');
    if (!container) return;

    if (state.cart.item_count === 0) {
        container.innerHTML = '<p class="empty-state">Your cart is empty.</p>';
        return;
    }

    container.innerHTML = `
        <div style="margin-top: 20px;">
            ${state.cart.items.map(item => `
                <div style="display: flex; gap: 20px; padding: 20px 0; border-bottom: 1px solid #ddd;">
                    <img src="${item.product_image || 'https://via.placeholder.com/100'}" style="width: 100px; height: 100px; object-fit: contain;">
                    <div style="flex-grow: 1;">
                        <h3 style="font-size: 18px;">${item.product_name}</h3>
                        <p style="font-weight: 700; margin-top: 5px;">₹${Math.floor(item.product_price * 83)}</p>
                        <div style="margin-top: 10px; display: flex; align-items: center; gap: 10px;">
                            <label style="font-size: 12px;">Qty:</label>
                            <input type="number" value="${item.quantity}" min="1" style="width: 50px;" onchange="updateCartItem(${item.id}, this.value)">
                            <button class="btn-text" style="color: var(--link); font-size: 12px;" onclick="removeCartItem(${item.id})">Delete</button>
                        </div>
                    </div>
                    <div style="text-align: right;">
                        <p style="font-weight: 700; font-size: 18px;">₹${Math.floor(item.subtotal * 83)}</p>
                    </div>
                </div>
            `).join('')}
            <div style="text-align: right; margin-top: 20px;">
                <h3 style="font-size: 20px;">Subtotal: ₹${Math.floor(state.cart.total * 83)}</h3>
                <button class="btn-primary" style="margin-top: 20px; padding: 10px 40px;" onclick="navigate('checkout')">Proceed to Buy</button>
            </div>
        </div>
    `;
}

async function updateCartItem(itemId, quantity) {
    try {
        await apiFetch('/store/cart/', {
            method: 'PATCH',
            body: JSON.stringify({ item_id: itemId, quantity })
        });
        fetchCart();
        renderCart();
    } catch (err) {}
}

async function removeCartItem(itemId) {
    try {
        await apiFetch('/store/cart/', {
            method: 'DELETE',
            body: JSON.stringify({ item_id: itemId })
        });
        fetchCart();
        renderCart();
    } catch (err) {}
}

function renderCheckout() {
    const summary = document.getElementById('checkout-summary');
    if (!summary) return;
    
    if (state.cart && state.cart.items && state.cart.items.length > 0) {
        const subtotal = parseFloat(state.cart.total);
        const shipping = subtotal > 500 ? 0 : 40;
        const total = subtotal + shipping;
        
        summary.innerHTML = `
            <div class="summary-box" style="background: #f8f9fa; padding: 16px; border-radius: 8px; margin: 20px 0;">
                <h3 style="margin-bottom: 12px; border-bottom: 1px solid #ddd; padding-bottom: 8px;">Order Summary</h3>
                ${state.cart.items.map(item => `
                    <div style="display: flex; justify-content: space-between; margin: 8px 0; font-size: 14px;">
                        <span>${item.product_name} x ${item.quantity}</span>
                        <span>₹${Math.floor(item.subtotal * 83)}</span>
                    </div>
                `).join('')}
                <div style="border-top: 1px solid #ddd; margin-top: 12px; padding-top: 12px;">
                    <div style="display: flex; justify-content: space-between; margin: 4px 0;">
                        <span>Subtotal</span>
                        <span>₹${Math.floor(subtotal * 83)}</span>
                    </div>
                    <div style="display: flex; justify-content: space-between; margin: 4px 0;">
                        <span>Shipping</span>
                        <span style="color: #26a541;">${shipping === 0 ? 'FREE' : '₹' + shipping}</span>
                    </div>
                    <div style="display: flex; justify-content: space-between; margin: 8px 0; font-weight: bold; font-size: 16px;">
                        <span>Total</span>
                        <span style="color: #B12704;">₹${Math.floor(total * 83)}</span>
                    </div>
                </div>
                ${shipping > 0 ? '<p style="font-size: 12px; color: #067d62; margin-top: 8px;">Add ₹' + Math.floor((500 - subtotal) * 83) + ' more for FREE Delivery!</p>' : '<p style="font-size: 12px; color: #26a541; margin-top: 8px;">✓ FREE Delivery eligible</p>'}
            </div>
        `;
    } else {
        summary.innerHTML = '<p style="color: #c40000; margin: 20px 0;">Your cart is empty. <a href="#" onclick="navigate(' + "'home'" + ')">Continue shopping</a></p>';
    }
}

// --- Orders ---
async function loadOrders() {
    if (!state.token) { navigate('login'); return; }
    try {
        const orders = await apiFetch('/store/orders/');
        const container = document.getElementById('orders-list');
        if (orders.results.length === 0) {
            container.innerHTML = '<p>You haven\'t placed any orders yet.</p>';
            return;
        }
        container.innerHTML = orders.results.map(o => `
            <div class="card-padding" style="margin-top: 20px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 13px; color: #555;">
                    <div>ORDER PLACED: ${new Date(o.created_at).toLocaleDateString()}</div>
                    <div>TOTAL: ₹${Math.floor(o.total_amount * 83)}</div>
                    <div>ORDER # ${o.id}</div>
                </div>
                <hr>
                <div style="margin-top: 15px;">
                    <p style="font-weight: 700; color: var(--success);">${o.status.toUpperCase()}</p>
                    ${o.items.map(i => `<p style="margin-top: 5px;">${i.product_name} x ${i.quantity}</p>`).join('')}
                </div>
            </div>
        `).join('');
    } catch (err) {}
}

// --- Profile / Account ---
async function loadProfile() {
    if (!state.token) { navigate('login'); return; }
    try {
        const user = await apiFetch('/accounts/profile/');
        state.user = user;
        localStorage.setItem('user', JSON.stringify(user));
        
        const form = document.getElementById('profile-form');
        form.first_name.value = user.first_name || '';
        form.last_name.value = user.last_name || '';
        form.email.value = user.email || '';
        if (user.profile) {
            form.address.value = user.profile.address || '';
            form.city.value = user.profile.city || '';
            form.state.value = user.profile.state || '';
        }
    } catch (err) {}
}

function showProfileSection(section) {
    const dashboard = document.querySelector('.dashboard-grid');
    const editSection = document.getElementById('profile-edit-section');
    const personal = document.getElementById('personal-fields');
    const address = document.getElementById('address-fields');
    const title = document.getElementById('profile-edit-title');

    dashboard.classList.add('hidden');
    editSection.classList.remove('hidden');
    personal.classList.add('hidden');
    address.classList.add('hidden');

    if (section === 'security') {
        title.textContent = 'Login & Security';
        personal.classList.remove('hidden');
    } else if (section === 'address') {
        title.textContent = 'Your Addresses';
        address.classList.remove('hidden');
    }
}

function hideProfileSection() {
    const dashboard = document.querySelector('.dashboard-grid');
    const editSection = document.getElementById('profile-edit-section');
    if (dashboard) dashboard.classList.remove('hidden');
    if (editSection) editSection.classList.add('hidden');
}

async function handleProfileUpdate(e) {
    if (e) e.preventDefault();
    const formData = new FormData(document.getElementById('profile-form'));
    const data = Object.fromEntries(formData.entries());

    const body = {
        first_name: data.first_name,
        last_name: data.last_name,
        email: data.email,
        profile: {
            address: data.address,
            city: data.city,
            state: data.state
        }
    };

    try {
        const updated = await apiFetch('/accounts/profile/', {
            method: 'PATCH',
            body: JSON.stringify(body)
        });
        state.user = updated;
        localStorage.setItem('user', JSON.stringify(updated));
        showToast('Profile updated', 'success');
        hideProfileSection();
    } catch (err) {}
}

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    updateAuthUI();
    loadProducts();
    loadFeaturedProducts();
    loadCategories();

    // Universal Nav
    document.body.addEventListener('click', e => {
        const page = e.target.closest('[data-page]')?.dataset.page;
        if (page) {
            e.preventDefault();
            navigate(page);
        }
    });

    // Logo
    document.getElementById('logo-btn').onclick = () => navigate('home');

    // Forms
    const loginForm = document.getElementById('login-form');
    if (loginForm) loginForm.onsubmit = handleLogin;

    const registerForm = document.getElementById('register-form');
    if (registerForm) registerForm.onsubmit = handleRegister;

    const profileForm = document.getElementById('profile-form');
    if (profileForm) profileForm.onsubmit = handleProfileUpdate;

    const checkoutForm = document.getElementById('checkout-form');
    if (checkoutForm) checkoutForm.onsubmit = async (e) => {
        e.preventDefault();
        const btn = checkoutForm.querySelector('button[type="submit"]');
        const btnText = btn.querySelector('.btn-text');
        const btnLoader = btn.querySelector('.btn-loader');
        
        // Show loading state
        btn.disabled = true;
        btnText.classList.add('hidden');
        btnLoader.classList.remove('hidden');
        
        const body = Object.fromEntries(new FormData(checkoutForm).entries());
        try {
            await apiFetch('/store/orders/', { method: 'POST', body: JSON.stringify(body) });
            showToast('Order placed successfully!', 'success');
            fetchCart();
            navigate('orders');
        } catch (err) {
            // Error is shown by apiFetch
        } finally {
            btn.disabled = false;
            btnText.classList.remove('hidden');
            btnLoader.classList.add('hidden');
        }
    };

    // Logout
    document.getElementById('logout-btn-header').onclick = handleLogout;

    // Search
    const searchBtn = document.querySelector('.search-btn');
    const searchInput = document.getElementById('search-input');
    const doSearch = () => {
        state.searchQuery = searchInput.value;
        loadProducts();
    };
    if (searchBtn) searchBtn.onclick = doSearch;
    if (searchInput) searchInput.onkeypress = (e) => { if (e.key === 'Enter') doSearch(); };

    // Sort dropdown
    const sortSelect = document.getElementById('sort-select');
    if (sortSelect) {
        sortSelect.onchange = () => {
            state.sortOrder = sortSelect.value;
            loadProducts();
        };
    }

    // Rating filters
    document.querySelectorAll('input[name="rating"]').forEach(radio => {
        radio.onchange = applyRatingFilter;
    });

    // Dashboard Tiles
    document.querySelectorAll('.dashboard-tile').forEach(tile => {
        tile.onclick = () => {
            const sub = tile.dataset.subpage;
            if (sub === 'orders') navigate('orders');
            else showProfileSection(sub);
        };
    });

    const backBtn = document.getElementById('back-to-dashboard');
    if (backBtn) backBtn.onclick = hideProfileSection;

    // Mobile Menu
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const mobileNav = document.getElementById('mobile-nav');
    const mobileNavClose = document.getElementById('mobile-nav-close');
    const mobileNavOverlay = document.getElementById('mobile-nav-overlay');
    
    function openMobileNav() {
        mobileNav.classList.add('active');
        mobileNavOverlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    }
    
    function closeMobileNav() {
        mobileNav.classList.remove('active');
        mobileNavOverlay.classList.remove('active');
        document.body.style.overflow = '';
    }
    
    if (mobileMenuBtn) mobileMenuBtn.onclick = openMobileNav;
    if (mobileNavClose) mobileNavClose.onclick = closeMobileNav;
    if (mobileNavOverlay) mobileNavOverlay.onclick = closeMobileNav;
    
    // Mobile nav links
    document.querySelectorAll('.mobile-nav-link').forEach(link => {
        link.onclick = (e) => {
            e.preventDefault();
            closeMobileNav();
            const page = link.dataset.page;
            const cat = link.dataset.cat;
            if (cat) state.currentCategory = cat;
            navigate(page);
        };
    });

    // Search Suggestions
    const searchSuggestions = document.getElementById('search-suggestions');
    let searchTimeout;
    
    async function showSearchSuggestions(query) {
        if (!query || query.length < 2) {
            searchSuggestions.classList.remove('active');
            return;
        }
        
        try {
            const data = await apiFetch(`/store/products/?search=${query}&page_size=5`);
            const products = data.results;
            
            if (products.length === 0) {
                searchSuggestions.innerHTML = '<div class="suggestion-item"><span class="suggestion-name">No products found</span></div>';
            } else {
                searchSuggestions.innerHTML = products.map(p => `
                    <div class="suggestion-item" data-slug="${p.slug}">
                        <img src="${p.image || p.image_url || 'https://via.placeholder.com/40'}" alt="${p.name}">
                        <div class="suggestion-text">
                            <div class="suggestion-name">${p.name}</div>
                            <div class="suggestion-price">₹${Math.floor(p.price * 83)}</div>
                        </div>
                    </div>
                `).join('');
                
                // Add click handlers
                searchSuggestions.querySelectorAll('.suggestion-item').forEach(item => {
                    item.onclick = () => {
                        const slug = item.dataset.slug;
                        const product = products.find(p => p.slug === slug);
                        if (product) {
                            searchSuggestions.classList.remove('active');
                            searchInput.value = '';
                            navigate('product', product);
                        }
                    };
                });
            }
            searchSuggestions.classList.add('active');
        } catch (err) {
            searchSuggestions.classList.remove('active');
        }
    }
    
    if (searchInput) {
        searchInput.oninput = () => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => showSearchSuggestions(searchInput.value), 300);
        };
        
        searchInput.onblur = () => {
            setTimeout(() => searchSuggestions.classList.remove('active'), 200);
        };
        
        searchInput.onfocus = () => {
            if (searchInput.value.length >= 2) {
                showSearchSuggestions(searchInput.value);
            }
        };
    }

    // Newsletter Form
    const newsletterForm = document.getElementById('newsletter-form');
    if (newsletterForm) {
        newsletterForm.onsubmit = (e) => {
            e.preventDefault();
            showToast('Thank you for subscribing!', 'success');
            newsletterForm.reset();
        };
    }
});

// Globals
window.navigate = navigate;
window.addToCart = addToCart;
window.updateCartItem = updateCartItem;
window.removeCartItem = removeCartItem;
window.loadFeaturedProducts = loadFeaturedProducts;
window.applyCategoryFilter = applyCategoryFilter;
window.applyPriceFilter = applyPriceFilter;
window.clearFilters = clearFilters;
