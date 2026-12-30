"use strict";

/* =========================================
   FARWA WORLD
   MULTILINGUAL APPLICATION CONTROLLER
   Founder: Faheem Baloch
========================================= */

document.addEventListener("DOMContentLoaded", function () {

    const searchForm = document.getElementById("searchForm");
    const searchInput = document.getElementById("globalSearch");
    const loginButton = document.getElementById("loginButton");
    const languageButton = document.getElementById("languageButton");

    const MESSAGES = {

        en: {
            updated: "Language preference updated.",
            enter: "Please enter a product, service or category.",
            results: "Search Results",
            noResults: "No Matching Results Found",
            tryAgain: "Try another search term or explore our categories.",
            login: "Account registration and secure login are coming soon.",
            select: "Select language"
        },

        ur: {
            updated: "زبان تبدیل ہوگئی ہے۔",
            enter: "براہ کرم کسی پروڈکٹ، خدمت یا شعبے کا نام لکھیں۔",
            results: "تلاش کے نتائج",
            noResults: "کوئی مماثل نتیجہ نہیں ملا",
            tryAgain: "کوئی دوسرا لفظ تلاش کریں یا ہمارے شعبے دیکھیں۔",
            login: "اکاؤنٹ بنانے اور محفوظ لاگ اِن کی سہولت جلد آرہی ہے۔",
            select: "زبان منتخب کریں"
        },

        ar: {
            updated: "تم تحديث تفضيل اللغة.",
            enter: "يرجى إدخال منتج أو خدمة أو فئة.",
            results: "نتائج البحث",
            noResults: "لم يتم العثور على نتائج مطابقة",
            tryAgain: "جرّب كلمة بحث أخرى أو استكشف الأقسام.",
            login: "سيتم توفير إنشاء الحساب وتسجيل الدخول الآمن قريباً.",
            select: "اختر اللغة"
        },

        fa: {
            updated: "تنظیم زبان به‌روزرسانی شد.",
            enter: "لطفاً نام محصول، خدمات یا دسته‌بندی را وارد کنید.",
            results: "نتایج جستجو",
            noResults: "نتیجه‌ای پیدا نشد",
            tryAgain: "عبارت دیگری را جستجو کنید یا دسته‌بندی‌ها را ببینید.",
            login: "ثبت‌نام حساب و ورود امن به‌زودی ارائه می‌شود.",
            select: "انتخاب زبان"
        },

        hi: {
            updated: "भाषा की सेटिंग अपडेट हो गई है।",
            enter: "कृपया उत्पाद, सेवा या श्रेणी दर्ज करें।",
            results: "खोज परिणाम",
            noResults: "कोई मिलान परिणाम नहीं मिला",
            tryAgain: "दूसरा शब्द खोजें या हमारी श्रेणियाँ देखें।",
            login: "खाता पंजीकरण और सुरक्षित लॉगिन जल्द उपलब्ध होंगे।",
            select: "भाषा चुनें"
        },

        es: {
            updated: "Preferencia de idioma actualizada.",
            enter: "Introduce un producto, servicio o categoría.",
            results: "Resultados de búsqueda",
            noResults: "No se encontraron resultados",
            tryAgain: "Prueba otra búsqueda o explora nuestras categorías.",
            login: "El registro y el inicio de sesión seguro estarán disponibles pronto.",
            select: "Seleccionar idioma"
        },

        fr: {
            updated: "Préférence linguistique mise à jour.",
            enter: "Saisissez un produit, un service ou une catégorie.",
            results: "Résultats de recherche",
            noResults: "Aucun résultat correspondant",
            tryAgain: "Essayez un autre terme ou explorez nos catégories.",
            login: "L'inscription et la connexion sécurisée seront bientôt disponibles.",
            select: "Choisir la langue"
        },

        de: {
            updated: "Spracheinstellung aktualisiert.",
            enter: "Bitte geben Sie ein Produkt, einen Dienst oder eine Kategorie ein.",
            results: "Suchergebnisse",
            noResults: "Keine passenden Ergebnisse gefunden",
            tryAgain: "Versuchen Sie einen anderen Suchbegriff oder entdecken Sie unsere Kategorien.",
            login: "Registrierung und sichere Anmeldung sind bald verfügbar.",
            select: "Sprache auswählen"
        },

        zh: {
            updated: "语言设置已更新。",
            enter: "请输入产品、服务或类别。",
            results: "搜索结果",
            noResults: "未找到匹配结果",
            tryAgain: "请尝试其他搜索词或浏览我们的类别。",
            login: "账户注册和安全登录功能即将推出。",
            select: "选择语言"
        },

        ja: {
            updated: "言語設定が更新されました。",
            enter: "商品、サービス、またはカテゴリーを入力してください。",
            results: "検索結果",
            noResults: "一致する結果が見つかりません",
            tryAgain: "別の言葉で検索するか、カテゴリーをご覧ください。",
            login: "アカウント登録と安全なログイン機能は近日公開予定です。",
            select: "言語を選択"
        },

        tr: {
            updated: "Dil tercihi güncellendi.",
            enter: "Lütfen bir ürün, hizmet veya kategori girin.",
            results: "Arama Sonuçları",
            noResults: "Eşleşen sonuç bulunamadı",
            tryAgain: "Başka bir kelime deneyin veya kategorilerimizi keşfedin.",
            login: "Hesap kaydı ve güvenli giriş yakında sunulacaktır.",
            select: "Dil seçin"
        },

        ru: {
            updated: "Языковые настройки обновлены.",
            enter: "Введите продукт, услугу или категорию.",
            results: "Результаты поиска",
            noResults: "Совпадений не найдено",
            tryAgain: "Попробуйте другой запрос или изучите наши категории.",
            login: "Регистрация и безопасный вход скоро появятся.",
            select: "Выберите язык"
        },

        pt: {
            updated: "Preferência de idioma atualizada.",
            enter: "Digite um produto, serviço ou categoria.",
            results: "Resultados da pesquisa",
            noResults: "Nenhum resultado correspondente encontrado",
            tryAgain: "Tente outro termo ou explore nossas categorias.",
            login: "O cadastro e o login seguro estarão disponíveis em breve.",
            select: "Selecionar idioma"
        },

        bn: {
            updated: "ভাষার পছন্দ আপডেট হয়েছে।",
            enter: "অনুগ্রহ করে পণ্য, পরিষেবা বা বিভাগ লিখুন।",
            results: "অনুসন্ধানের ফলাফল",
            noResults: "মিলযুক্ত কোনো ফলাফল পাওয়া যায়নি",
            tryAgain: "অন্য শব্দ দিয়ে অনুসন্ধান করুন অথবা বিভাগগুলো দেখুন।",
            login: "অ্যাকাউন্ট নিবন্ধন এবং নিরাপদ লগইন শীঘ্রই আসছে।",
            select: "ভাষা নির্বাচন করুন"
        },

        id: {
            updated: "Preferensi bahasa berhasil diperbarui.",
            enter: "Masukkan produk, layanan, atau kategori.",
            results: "Hasil Pencarian",
            noResults: "Tidak ditemukan hasil yang cocok",
            tryAgain: "Coba kata pencarian lain atau jelajahi kategori kami.",
            login: "Pendaftaran akun dan login aman segera tersedia.",
            select: "Pilih bahasa"
        }

    };

    function getLanguage() {

        return window.FARWA_LANGUAGE
            ? window.FARWA_LANGUAGE.get()
            : "en";

    }

    function getMessage(key) {

        const language = getLanguage();

        return (
            MESSAGES[language]?.[key] ||
            MESSAGES.en[key] ||
            ""
        );

    }

    /* =====================================
       INITIALIZE UI
    ===================================== */

    if (window.FARWA_UI) {
        window.FARWA_UI.initialize();
    }

    /* =====================================
       SEARCH RESULTS
    ===================================== */

    function createSearchResults() {

        let results = document.getElementById("searchResults");

        if (!results) {

            results = document.createElement("section");

            results.id = "searchResults";
            results.className = "search-results";

            const hero = document.querySelector(".hero");

            if (hero) {
                hero.insertAdjacentElement("afterend", results);
            }

        }

        return results;

    }

    function getSearchableItems() {

        const elements = document.querySelectorAll(
            ".category-card, .feature-section"
        );

        return Array.from(elements).map(function (element) {

            return {

                title: element.querySelector("h2, h3")
                    ?.textContent || "",

                description: element.textContent || "",

                keywords: element.textContent || "",

                id: element.id || "",

                element: element

            };

        });

    }

    function performSearch(query) {

        const results = createSearchResults();

        results.replaceChildren();

        const searchTerm = String(query || "").trim();

        if (!searchTerm) {

            const message = document.createElement("p");

            message.textContent = getMessage("enter");

            results.appendChild(message);

            results.scrollIntoView({
                behavior: "smooth"
            });

            return;

        }

        const items = getSearchableItems();

        let matches = [];

        if (window.FARWA_SEARCH) {

            matches = window.FARWA_SEARCH.search(
                searchTerm,
                items
            );

        } else {

            const term = searchTerm.toLowerCase();

            matches = items.filter(function (item) {

                return (
                    item.title.toLowerCase().includes(term) ||
                    item.description.toLowerCase().includes(term)
                );

            });

        }

        const heading = document.createElement("h2");

        heading.textContent = matches.length
            ? getMessage("results")
            : getMessage("noResults");

        heading.className = "search-results-heading";

        results.appendChild(heading);

        if (matches.length === 0) {

            const message = document.createElement("p");

            message.textContent = getMessage("tryAgain");

            results.appendChild(message);

        } else {

            const grid = document.createElement("div");

            grid.className = "search-results-grid";

            matches.forEach(function (item) {

                if (!item.element) return;

                grid.appendChild(
                    item.element.cloneNode(true)
                );

            });

            results.appendChild(grid);

        }

        results.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    }

    if (searchForm && searchInput) {

        searchForm.addEventListener("submit", function (event) {

            event.preventDefault();

            performSearch(searchInput.value);

        });

    }

    /* =====================================
       LANGUAGE SELECTOR
    ===================================== */

    const languageNames = {

        en: "English",
        ur: "اردو",
        ar: "العربية",
        fa: "فارسی",
        hi: "हिन्दी",
        es: "Español",
        fr: "Français",
        de: "Deutsch",
        zh: "中文",
        ja: "日本語",
        tr: "Türkçe",
        ru: "Русский",
        pt: "Português",
        bn: "বাংলা",
        id: "Bahasa Indonesia"

    };

    function createLanguageSelector() {

        let selector = document.getElementById(
            "farwaLanguageSelector"
        );

        if (selector) return selector;

        selector = document.createElement("select");

        selector.id = "farwaLanguageSelector";

        selector.setAttribute(
            "aria-label",
            getMessage("select")
        );

        const supported =
            window.FARWA_LANGUAGE?.getSupportedLanguages() || ["en"];

        supported.forEach(function (code) {

            const option = document.createElement("option");

            option.value = code;

            option.textContent = languageNames[code] || code;

            selector.appendChild(option);

        });

        selector.style.padding = "8px";
        selector.style.margin = "5px";

        if (languageButton) {

            languageButton.insertAdjacentElement(
                "afterend",
                selector
            );

        }

        selector.addEventListener("change", function () {

            if (window.FARWA_LANGUAGE) {

                const success = window.FARWA_LANGUAGE.set(
                    selector.value
                );

                if (success && window.FARWA_UI) {

                    window.FARWA_UI.success(
                        getMessage("updated")
                    );

                }

            }

        });

        return selector;

    }

    if (languageButton) {

        languageButton.addEventListener("click", function () {

            const selector = createLanguageSelector();

            selector.hidden = !selector.hidden;

            if (!selector.hidden) {
                selector.focus();
            }

        });

    }

    /* =====================================
       RESTORE SAVED LANGUAGE
    ===================================== */

    if (window.FARWA_LANGUAGE) {

        window.FARWA_LANGUAGE.initialize();

        const selector = createLanguageSelector();

        selector.value = getLanguage();

        selector.hidden = true;

    }

    /* =====================================
       LOGIN BUTTON
    ===================================== */

    if (loginButton) {

        loginButton.addEventListener("click", function () {

            if (window.FARWA_UI) {

                window.FARWA_UI.notify(
                    getMessage("login")
                );

            } else {

                alert(getMessage("login"));

            }

        });

    }

    /* =====================================
       LANGUAGE CHANGE LISTENER
    ===================================== */

    window.addEventListener(
        "farwa:language-changed",
        function () {

            const selector = document.getElementById(
                "farwaLanguageSelector"
            );

            if (selector) {
                selector.value = getLanguage();
                selector.setAttribute(
                    "aria-label",
                    getMessage("select")
                );
            }

        }
    );

    /* =====================================
       COPYRIGHT YEAR
    ===================================== */

    const copyright = document.querySelector(
        ".main-footer p:last-child"
    );

    if (copyright) {

        copyright.textContent =
            "© " +
            new Date().getFullYear() +
            " Farwa World. All Rights Reserved.";

    }

    console.log(
        "Farwa World multilingual application initialized."
    );

});
