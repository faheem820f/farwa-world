<!DOCTYPE html><html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0"><title>My Wishlist | Farwa World</title>
<meta name="description" content="Save your favourite products and find them easily at Farwa World.">

<style>
    :root {
        --primary: #10243a;
        --secondary: #176b87;
        --accent: #e5ad45;
        --background: #f5f7fa;
        --white: #ffffff;
        --text: #243447;
        --muted: #718096;
        --border: #e5eaf0;
        --danger: #c0392b;
    }

    * {
        box-sizing: border-box;
    }

    body {
        margin: 0;
        font-family: Arial, sans-serif;
        background: var(--background);
        color: var(--text);
    }

    header {
        background: var(--primary);
        color: var(--white);
        padding: 16px 5%;
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 15px;
    }

    .logo {
        color: var(--white);
        text-decoration: none;
        font-size: 23px;
        font-weight: bold;
    }

    .logo span {
        color: var(--accent);
    }

    nav {
        display: flex;
        gap: 18px;
        flex-wrap: wrap;
    }

    nav a {
        color: white;
        text-decoration: none;
        font-size: 14px;
    }

    nav a:hover {
        color: var(--accent);
    }

    .page-container {
        width: 92%;
        max-width: 1200px;
        margin: 35px auto;
    }

    .page-heading {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 25px;
    }

    .page-heading h1 {
        margin: 0 0 8px;
        color: var(--primary);
    }

    .page-heading p {
        margin: 0;
        color: var(--muted);
    }

    .wishlist-count {
        background: #fff4dc;
        color: #805b16;
        padding: 10px 16px;
        border-radius: 25px;
        font-size: 14px;
        font-weight: bold;
    }

    #wishlistItems {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 20px;
    }

    .wishlist-item {
        background: var(--white);
        border: 1px solid var(--border);
        border-radius: 12px;
        overflow: hidden;
        padding: 14px;
        box-shadow: 0 4px 15px rgba(16, 36, 58, 0.05);
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .wishlist-item img {
        width: 100%;
        height: 190px;
        object-fit: contain;
        background: #f8fafc;
        border-radius: 8px;
    }

    .wishlist-item h3 {
        margin: 5px 0 0;
        color: var(--primary);
        font-size: 17px;
    }

    .product-price {
        color: var(--secondary);
        font-weight: bold;
        font-size: 18px;
        margin: 0;
    }

    .wishlist-item p {
        margin: 0;
        color: var(--muted);
    }

    .wishlist-item .btn,
    .wishlist-item button {
        display: block;
        width: 100%;
        text-align: center;
        padding: 11px;
        border-radius: 7px;
        border: none;
        font-size: 14px;
        font-weight: bold;
        cursor: pointer;
        text-decoration: none;
    }

    .wishlist-item .btn {
        background: var(--primary);
        color: white;
    }

    .wishlist-item button:not(:last-child) {
        background: var(--secondary);
        color: white;
    }

    .wishlist-item button:last-child {
        background: #fff0ed;
        color: var(--danger);
    }

    .wishlist-item button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .empty-message {
        grid-column: 1 / -1;
        background: white;
        padding: 45px 20px;
        text-align: center;
        border-radius: 12px;
        color: var(--muted);
        border: 1px solid var(--border);
    }

    footer {
        margin-top: 60px;
        padding: 25px 15px;
        background: var(--primary);
        color: white;
        text-align: center;
    }

    footer a {
        color: var(--accent);
        text-decoration: none;
        margin: 0 8px;
    }

    @media (max-width: 900px) {
        #wishlistItems {
            grid-template-columns: repeat(3, minmax(0, 1fr));
        }
    }

    @media (max-width: 650px) {
        header {
            justify-content: center;
        }

        nav {
            justify-content: center;
        }

        #wishlistItems {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
        }

        .wishlist-item {
            padding: 10px;
        }

        .wishlist-item img {
            height: 145px;
        }

        .wishlist-item h3 {
            font-size: 14px;
        }

        .wishlist-item .btn,
        .wishlist-item button {
            font-size: 12px;
            padding: 10px 5px;
        }
    }

    @media (max-width: 350px) {
        #wishlistItems {
            grid-template-columns: 1fr;
        }
    }
</style>

</head><body><header>
    <a class="logo" href="index.html">
        Farwa <span>World</span>
    </a>

    <nav>
        <a href="marketplace.html">Marketplace</a>
        <a href="cart.html">My Cart</a>
        <a href="wishlist.html">Wishlist</a>
        <a href="account.html">My Account</a>
    </nav>
</header>

<main class="page-container">

    <section class="page-heading">
        <div>
            <h1>My Wishlist ❤️</h1>
            <p>Your favourite products, saved in one place.</p>
        </div>

        <div class="wishlist-count">
            Saved Products:
            <span id="wishlistCount">0</span>
        </div>
    </section>

    <section id="wishlistItems" aria-live="polite">
        <div class="empty-message">
            Loading your wishlist...
        </div>
    </section>

</main>

<footer>
    <p>© <span id="year"></span> Farwa World. All rights reserved.</p>

    <p>
        <a href="about.html">About</a>
        <a href="contact.html">Contact</a>
        <a href="privacy.html">Privacy</a>
        <a href="terms.html">Terms</a>
    </p>
</footer>

<script src="config.js"></script>
<script src="supabase-client.js"></script>
<script src="wishlist.js"></script>

<script>
    document.getElementById("year").textContent =
        new Date().getFullYear();

    const wishlistContainer =
        document.getElementById("wishlistItems");

    const observer = new MutationObserver(() => {
        const count = wishlistContainer.querySelectorAll(
            ".wishlist-item"
        ).length;

        document.getElementById("wishlistCount").textContent =
            count;
    });

    observer.observe(wishlistContainer, {
        childList: true
    });
</script>

</body>
</html>
