"use strict";

/* =========================================
   FARWA WORLD
   MULTILINGUAL LANGUAGE ENGINE
   Founder: Faheem Baloch
   Supported Languages: 15
========================================= */

(function () {

    const STORAGE_KEY = "farwa_world_language";
    const EVENT_NAME = "farwa:language-changed";

    const LANGUAGES = [
        "en", "ur", "ar", "fa", "hi",
        "es", "fr", "de", "zh", "ja",
        "tr", "ru", "pt", "bn", "id"
    ];

    const RTL_LANGUAGES = ["ur", "ar", "fa"];

    const LANGUAGE_NAMES = {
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

    let currentLanguage = "en";

    /* =====================================
       TRANSLATION DATABASE
    ===================================== */

    const TRANSLATIONS = {

        en: {
            home: "Home",
            explore: "Explore",
            marketplace: "Marketplace",
            services: "Services",
            about: "About",
            signin: "Sign In",
            language: "🌐 Language",
            welcome: "WELCOME TO FARWA WORLD",
            title: "Everything the World Needs,",
            subtitle: "All in One Place.",
            description: "Discover information, products, services, education, business opportunities and digital solutions worldwide.",
            searchPlaceholder: "What are you looking for?",
            search: "Search",
            tagline: "One World. Every Need. One Platform.",
            discover: "DISCOVER",
            exploreTitle: "Explore Farwa World",
            exploreDescription: "Explore different areas of the global platform.",
            aboutTitle: "About Farwa World",
            aboutDescription: "Farwa World is an ambitious global platform designed to bring information, services, commerce and digital opportunities together in one place.",
            footerDescription: "Everything the World Needs, All in One Place.",
            aboutUs: "About Us",
            contact: "Contact",
            privacy: "Privacy Policy",
            terms: "Terms of Service",
            rights: "All Rights Reserved."
        },

        ur: {
            home: "ہوم",
            explore: "دریافت کریں",
            marketplace: "آن لائن بازار",
            services: "خدمات",
            about: "تعارف",
            signin: "سائن اِن",
            language: "🌐 زبان",
            welcome: "فروہ ورلڈ میں خوش آمدید",
            title: "دنیا کی ہر ضرورت،",
            subtitle: "ایک ہی جگہ پر۔",
            description: "دنیا بھر کی معلومات، مصنوعات، خدمات، تعلیم، کاروباری مواقع اور ڈیجیٹل سہولیات دریافت کریں۔",
            searchPlaceholder: "آپ کیا تلاش کر رہے ہیں؟",
            search: "تلاش کریں",
            tagline: "ایک دنیا، ہر ضرورت، ایک پلیٹ فارم۔",
            discover: "دریافت",
            exploreTitle: "فروہ ورلڈ دریافت کریں",
            exploreDescription: "اس عالمی پلیٹ فارم کے مختلف شعبے دریافت کریں۔",
            aboutTitle: "فروہ ورلڈ کے بارے میں",
            aboutDescription: "فروہ ورلڈ ایک عالمی پلیٹ فارم ہے جس کا مقصد معلومات، خدمات، تجارت اور ڈیجیٹل مواقع کو ایک ہی جگہ جمع کرنا ہے۔",
            footerDescription: "دنیا کی ہر ضرورت، ایک ہی جگہ پر۔",
            aboutUs: "ہمارے بارے میں",
            contact: "رابطہ",
            privacy: "رازداری کی پالیسی",
            terms: "استعمال کی شرائط",
            rights: "جملہ حقوق محفوظ ہیں۔"
        },

        ar: {
            home: "الرئيسية",
            explore: "استكشف",
            marketplace: "السوق",
            services: "الخدمات",
            about: "حول المنصة",
            signin: "تسجيل الدخول",
            language: "🌐 اللغة",
            welcome: "مرحباً بكم في فروة وورلد",
            title: "كل ما يحتاجه العالم،",
            subtitle: "في مكان واحد.",
            description: "اكتشف المعلومات والمنتجات والخدمات والتعليم وفرص الأعمال والحلول الرقمية حول العالم.",
            searchPlaceholder: "ما الذي تبحث عنه؟",
            search: "بحث",
            tagline: "عالم واحد. كل الاحتياجات. منصة واحدة.",
            discover: "اكتشف",
            exploreTitle: "استكشف فروة وورلد",
            exploreDescription: "استكشف مختلف مجالات المنصة العالمية.",
            aboutTitle: "حول فروة وورلد",
            aboutDescription: "فروة وورلد منصة عالمية طموحة تجمع المعلومات والخدمات والتجارة والفرص الرقمية في مكان واحد.",
            footerDescription: "كل ما يحتاجه العالم في مكان واحد.",
            aboutUs: "من نحن",
            contact: "اتصل بنا",
            privacy: "سياسة الخصوصية",
            terms: "شروط الخدمة",
            rights: "جميع الحقوق محفوظة."
        },

        fa: {
            home: "خانه",
            explore: "کاوش",
            marketplace: "بازار",
            services: "خدمات",
            about: "درباره",
            signin: "ورود",
            language: "🌐 زبان",
            welcome: "به فروه ورلد خوش آمدید",
            title: "هر آنچه جهان نیاز دارد،",
            subtitle: "در یک مکان.",
            description: "اطلاعات، محصولات، خدمات، آموزش، فرصت‌های تجاری و راهکارهای دیجیتال را در سراسر جهان کشف کنید.",
            searchPlaceholder: "دنبال چه چیزی هستید؟",
            search: "جستجو",
            tagline: "یک جهان، هر نیاز، یک پلتفرم.",
            discover: "کشف کنید",
            exploreTitle: "فروه ورلد را کاوش کنید",
            exploreDescription: "بخش‌های مختلف این پلتفرم جهانی را بررسی کنید.",
            aboutTitle: "درباره فروه ورلد",
            aboutDescription: "فروه ورلد یک پلتفرم جهانی است که اطلاعات، خدمات، تجارت و فرصت‌های دیجیتال را در یک مکان گرد هم می‌آورد.",
            footerDescription: "هر آنچه جهان نیاز دارد، در یک مکان.",
            aboutUs: "درباره ما",
            contact: "تماس",
            privacy: "سیاست حفظ حریم خصوصی",
            terms: "شرایط خدمات",
            rights: "تمامی حقوق محفوظ است."
        },

        hi: {
            home: "होम",
            explore: "खोजें",
            marketplace: "बाज़ार",
            services: "सेवाएँ",
            about: "हमारे बारे में",
            signin: "साइन इन",
            language: "🌐 भाषा",
            welcome: "फ़रवा वर्ल्ड में आपका स्वागत है",
            title: "दुनिया की हर ज़रूरत,",
            subtitle: "एक ही जगह पर।",
            description: "दुनिया भर में जानकारी, उत्पाद, सेवाएँ, शिक्षा, व्यापार के अवसर और डिजिटल समाधान खोजें।",
            searchPlaceholder: "आप क्या खोज रहे हैं?",
            search: "खोजें",
            tagline: "एक दुनिया। हर ज़रूरत। एक प्लेटफ़ॉर्म।",
            discover: "खोजें",
            exploreTitle: "फ़रवा वर्ल्ड एक्सप्लोर करें",
            exploreDescription: "वैश्विक प्लेटफ़ॉर्म के विभिन्न क्षेत्रों को खोजें।",
            aboutTitle: "फ़रवा वर्ल्ड के बारे में",
            aboutDescription: "फ़रवा वर्ल्ड एक वैश्विक प्लेटफ़ॉर्म है जो जानकारी, सेवाएँ, व्यापार और डिजिटल अवसरों को एक जगह लाता है।",
            footerDescription: "दुनिया की हर ज़रूरत, एक ही जगह पर।",
            aboutUs: "हमारे बारे में",
            contact: "संपर्क",
            privacy: "गोपनीयता नीति",
            terms: "सेवा की शर्तें",
            rights: "सर्वाधिकार सुरक्षित।"
        },

        es: {
            home: "Inicio",
            explore: "Explorar",
            marketplace: "Mercado",
            services: "Servicios",
            about: "Acerca de",
            signin: "Iniciar sesión",
            language: "🌐 Idioma",
            welcome: "BIENVENIDO A FARWA WORLD",
            title: "Todo lo que el mundo necesita,",
            subtitle: "En un solo lugar.",
            description: "Descubre información, productos, servicios, educación, oportunidades de negocio y soluciones digitales en todo el mundo.",
            searchPlaceholder: "¿Qué estás buscando?",
            search: "Buscar",
            tagline: "Un mundo. Cada necesidad. Una plataforma.",
            discover: "DESCUBRIR",
            exploreTitle: "Explora Farwa World",
            exploreDescription: "Explora diferentes áreas de la plataforma global.",
            aboutTitle: "Acerca de Farwa World",
            aboutDescription: "Farwa World es una plataforma global diseñada para reunir información, servicios, comercio y oportunidades digitales.",
            footerDescription: "Todo lo que el mundo necesita, en un solo lugar.",
            aboutUs: "Sobre nosotros",
            contact: "Contacto",
            privacy: "Política de privacidad",
            terms: "Términos del servicio",
            rights: "Todos los derechos reservados."
        },

        fr: {
            home: "Accueil",
            explore: "Explorer",
            marketplace: "Marché",
            services: "Services",
            about: "À propos",
            signin: "Connexion",
            language: "🌐 Langue",
            welcome: "BIENVENUE SUR FARWA WORLD",
            title: "Tout ce dont le monde a besoin,",
            subtitle: "En un seul endroit.",
            description: "Découvrez des informations, des produits, des services, des formations, des opportunités commerciales et des solutions numériques dans le monde entier.",
            searchPlaceholder: "Que recherchez-vous ?",
            search: "Rechercher",
            tagline: "Un monde. Chaque besoin. Une plateforme.",
            discover: "DÉCOUVRIR",
            exploreTitle: "Explorez Farwa World",
            exploreDescription: "Explorez les différents domaines de la plateforme mondiale.",
            aboutTitle: "À propos de Farwa World",
            aboutDescription: "Farwa World est une plateforme mondiale qui rassemble informations, services, commerce et opportunités numériques.",
            footerDescription: "Tout ce dont le monde a besoin, en un seul endroit.",
            aboutUs: "À propos de nous",
            contact: "Contact",
            privacy: "Politique de confidentialité",
            terms: "Conditions d'utilisation",
            rights: "Tous droits réservés."
        },

        de: {
            home: "Startseite",
            explore: "Entdecken",
            marketplace: "Marktplatz",
            services: "Dienstleistungen",
            about: "Über uns",
            signin: "Anmelden",
            language: "🌐 Sprache",
            welcome: "WILLKOMMEN BEI FARWA WORLD",
            title: "Alles, was die Welt braucht,",
            subtitle: "An einem Ort.",
            description: "Entdecken Sie Informationen, Produkte, Dienstleistungen, Bildung, Geschäftsmöglichkeiten und digitale Lösungen weltweit.",
            searchPlaceholder: "Wonach suchen Sie?",
            search: "Suchen",
            tagline: "Eine Welt. Jeder Bedarf. Eine Plattform.",
            discover: "ENTDECKEN",
            exploreTitle: "Farwa World entdecken",
            exploreDescription: "Entdecken Sie verschiedene Bereiche der globalen Plattform.",
            aboutTitle: "Über Farwa World",
            aboutDescription: "Farwa World ist eine globale Plattform, die Informationen, Dienstleistungen, Handel und digitale Möglichkeiten vereint.",
            footerDescription: "Alles, was die Welt braucht, an einem Ort.",
            aboutUs: "Über uns",
            contact: "Kontakt",
            privacy: "Datenschutzerklärung",
            terms: "Nutzungsbedingungen",
            rights: "Alle Rechte vorbehalten."
        },

        zh: {
            home: "首页",
            explore: "探索",
            marketplace: "市场",
            services: "服务",
            about: "关于我们",
            signin: "登录",
            language: "🌐 语言",
            welcome: "欢迎来到 FARWA WORLD",
            title: "世界所需的一切，",
            subtitle: "尽在一处。",
            description: "探索全球信息、产品、服务、教育、商业机会和数字解决方案。",
            searchPlaceholder: "您正在寻找什么？",
            search: "搜索",
            tagline: "一个世界。所有需求。一个平台。",
            discover: "发现",
            exploreTitle: "探索 Farwa World",
            exploreDescription: "探索全球平台的不同领域。",
            aboutTitle: "关于 Farwa World",
            aboutDescription: "Farwa World 是一个全球平台，旨在汇集信息、服务、商业和数字机会。",
            footerDescription: "世界所需的一切，尽在一处。",
            aboutUs: "关于我们",
            contact: "联系",
            privacy: "隐私政策",
            terms: "服务条款",
            rights: "版权所有。"
        },

        ja: {
            home: "ホーム",
            explore: "探す",
            marketplace: "マーケット",
            services: "サービス",
            about: "概要",
            signin: "ログイン",
            language: "🌐 言語",
            welcome: "FARWA WORLDへようこそ",
            title: "世界が必要とするすべてを、",
            subtitle: "ひとつの場所に。",
            description: "世界中の情報、商品、サービス、教育、ビジネス機会、デジタルソリューションを見つけましょう。",
            searchPlaceholder: "何をお探しですか？",
            search: "検索",
            tagline: "ひとつの世界。すべてのニーズ。ひとつのプラットフォーム。",
            discover: "発見",
            exploreTitle: "Farwa Worldを探索",
            exploreDescription: "グローバルプラットフォームのさまざまな分野を探索しましょう。",
            aboutTitle: "Farwa Worldについて",
            aboutDescription: "Farwa Worldは情報、サービス、商取引、デジタル機会を一か所に集めるグローバルプラットフォームです。",
            footerDescription: "世界が必要とするすべてを、ひとつの場所に。",
            aboutUs: "私たちについて",
            contact: "お問い合わせ",
            privacy: "プライバシーポリシー",
            terms: "利用規約",
            rights: "全著作権所有。"
        },

        tr: {
            home: "Ana Sayfa",
            explore: "Keşfet",
            marketplace: "Pazar",
            services: "Hizmetler",
            about: "Hakkımızda",
            signin: "Giriş Yap",
            language: "🌐 Dil",
            welcome: "FARWA WORLD'E HOŞ GELDİNİZ",
            title: "Dünyanın İhtiyaç Duyduğu Her Şey,",
            subtitle: "Tek Bir Yerde.",
            description: "Dünya çapında bilgi, ürün, hizmet, eğitim, iş fırsatları ve dijital çözümleri keşfedin.",
            searchPlaceholder: "Ne arıyorsunuz?",
            search: "Ara",
            tagline: "Tek Dünya. Her İhtiyaç. Tek Platform.",
            discover: "KEŞFET",
            exploreTitle: "Farwa World'ü Keşfedin",
            exploreDescription: "Küresel platformun farklı alanlarını keşfedin.",
            aboutTitle: "Farwa World Hakkında",
            aboutDescription: "Farwa World, bilgi, hizmet, ticaret ve dijital fırsatları bir araya getiren küresel bir platformdur.",
            footerDescription: "Dünyanın ihtiyaç duyduğu her şey tek bir yerde.",
            aboutUs: "Hakkımızda",
            contact: "İletişim",
            privacy: "Gizlilik Politikası",
            terms: "Hizmet Şartları",
            rights: "Tüm hakları saklıdır."
        },

        ru: {
            home: "Главная",
            explore: "Обзор",
            marketplace: "Магазин",
            services: "Услуги",
            about: "О нас",
            signin: "Войти",
            language: "🌐 Язык",
            welcome: "ДОБРО ПОЖАЛОВАТЬ В FARWA WORLD",
            title: "Всё, что нужно миру,",
            subtitle: "В одном месте.",
            description: "Откройте для себя информацию, товары, услуги, образование, деловые возможности и цифровые решения по всему миру.",
            searchPlaceholder: "Что вы ищете?",
            search: "Поиск",
            tagline: "Один мир. Все потребности. Одна платформа.",
            discover: "ОТКРЫТЬ",
            exploreTitle: "Исследуйте Farwa World",
            exploreDescription: "Изучите различные разделы глобальной платформы.",
            aboutTitle: "О Farwa World",
            aboutDescription: "Farwa World — глобальная платформа, объединяющая информацию, услуги, торговлю и цифровые возможности.",
            footerDescription: "Всё, что нужно миру, в одном месте.",
            aboutUs: "О нас",
            contact: "Контакты",
            privacy: "Политика конфиденциальности",
            terms: "Условия использования",
            rights: "Все права защищены."
        },

        pt: {
            home: "Início",
            explore: "Explorar",
            marketplace: "Mercado",
            services: "Serviços",
            about: "Sobre",
            signin: "Entrar",
            language: "🌐 Idioma",
            welcome: "BEM-VINDO AO FARWA WORLD",
            title: "Tudo o que o mundo precisa,",
            subtitle: "Em um só lugar.",
            description: "Descubra informações, produtos, serviços, educação, oportunidades de negócios e soluções digitais em todo o mundo.",
            searchPlaceholder: "O que você está procurando?",
            search: "Pesquisar",
            tagline: "Um mundo. Cada necessidade. Uma plataforma.",
            discover: "DESCOBRIR",
            exploreTitle: "Explore Farwa World",
            exploreDescription: "Explore diferentes áreas da plataforma global.",
            aboutTitle: "Sobre Farwa World",
            aboutDescription: "Farwa World é uma plataforma global que reúne informações, serviços, comércio e oportunidades digitais.",
            footerDescription: "Tudo o que o mundo precisa, em um só lugar.",
            aboutUs: "Sobre nós",
            contact: "Contato",
            privacy: "Política de privacidade",
            terms: "Termos de serviço",
            rights: "Todos os direitos reservados."
        },

        bn: {
            home: "হোম",
            explore: "অন্বেষণ",
            marketplace: "বাজার",
            services: "সেবা",
            about: "সম্পর্কে",
            signin: "সাইন ইন",
            language: "🌐 ভাষা",
            welcome: "ফারওয়া ওয়ার্ল্ডে স্বাগতম",
            title: "বিশ্বের যা কিছু প্রয়োজন,",
            subtitle: "সব এক জায়গায়।",
            description: "বিশ্বজুড়ে তথ্য, পণ্য, সেবা, শিক্ষা, ব্যবসার সুযোগ এবং ডিজিটাল সমাধান আবিষ্কার করুন।",
            searchPlaceholder: "আপনি কী খুঁজছেন?",
            search: "অনুসন্ধান",
            tagline: "এক বিশ্ব। প্রতিটি প্রয়োজন। একটি প্ল্যাটফর্ম।",
            discover: "আবিষ্কার করুন",
            exploreTitle: "ফারওয়া ওয়ার্ল্ড অন্বেষণ করুন",
            exploreDescription: "বিশ্বব্যাপী প্ল্যাটফর্মের বিভিন্ন ক্ষেত্র অন্বেষণ করুন।",
            aboutTitle: "ফারওয়া ওয়ার্ল্ড সম্পর্কে",
            aboutDescription: "ফারওয়া ওয়ার্ল্ড একটি বৈশ্বিক প্ল্যাটফর্ম যা তথ্য, সেবা, বাণিজ্য এবং ডিজিটাল সুযোগ একত্রিত করে।",
            footerDescription: "বিশ্বের যা কিছু প্রয়োজন, সব এক জায়গায়।",
            aboutUs: "আমাদের সম্পর্কে",
            contact: "যোগাযোগ",
            privacy: "গোপনীয়তা নীতি",
            terms: "সেবার শর্তাবলী",
            rights: "সর্বস্বত্ব সংরক্ষিত।"
        },

        id: {
            home: "Beranda",
            explore: "Jelajahi",
            marketplace: "Pasar",
            services: "Layanan",
            about: "Tentang",
            signin: "Masuk",
            language: "🌐 Bahasa",
            welcome: "SELAMAT DATANG DI FARWA WORLD",
            title: "Semua yang Dibutuhkan Dunia,",
            subtitle: "Di Satu Tempat.",
            description: "Temukan informasi, produk, layanan, pendidikan, peluang bisnis, dan solusi digital di seluruh dunia.",
            searchPlaceholder: "Apa yang sedang Anda cari?",
            search: "Cari",
            tagline: "Satu Dunia. Setiap Kebutuhan. Satu Platform.",
            discover: "TEMUKAN",
            exploreTitle: "Jelajahi Farwa World",
            exploreDescription: "Jelajahi berbagai bidang platform global.",
            aboutTitle: "Tentang Farwa World",
            aboutDescription: "Farwa World adalah platform global yang menyatukan informasi, layanan, perdagangan, dan peluang digital.",
            footerDescription: "Semua yang dibutuhkan dunia, di satu tempat.",
            aboutUs: "Tentang Kami",
            contact: "Kontak",
            privacy: "Kebijakan Privasi",
            terms: "Ketentuan Layanan",
            rights: "Hak cipta dilindungi."
        }

    };

    /* =====================================
       GET LANGUAGE DIRECTION
    ===================================== */

    function getDirection(language) {

        return RTL_LANGUAGES.includes(language)
            ? "rtl"
            : "ltr";
    }

    /* =====================================
       TRANSLATE HOMEPAGE
    ===================================== */

    function translatePage() {

        const t = TRANSLATIONS[currentLanguage] || TRANSLATIONS.en;

        const setText = function (selector, value) {

            const element = document.querySelector(selector);

            if (element && value) {
                element.textContent = value;
            }
        };

        /* Header navigation */

        const nav = document.querySelectorAll(".main-nav a");

        const navKeys = [
            "home",
            "explore",
            "marketplace",
            "services",
            "about"
        ];

        nav.forEach(function (element, index) {

            if (t[navKeys[index]]) {
                element.textContent = t[navKeys[index]];
            }

        });

        /* Header buttons */

        setText("#languageButton", t.language);
        setText("#loginButton", t.signin);

        /* Hero section */

        setText(".hero-label", t.welcome);

        const title = document.querySelector(".hero h1");

        if (title) {

            const span = title.querySelector("span");

            title.textContent = t.title + " ";

            if (span) {
                title.appendChild(span);
                span.textContent = t.subtitle;
            }

        }

        setText(".hero-content > p", t.description);

        const search = document.getElementById("globalSearch");

        if (search) {
            search.placeholder = t.searchPlaceholder;
            search.setAttribute("aria-label", t.searchPlaceholder);
        }

        setText("#searchForm button", t.search);
        setText(".hero-note", t.tagline);

        /* Explore section */

        setText(".section-heading > span", t.discover);
        setText(".section-heading h2", t.exploreTitle);
        setText(".section-heading p", t.exploreDescription);

        /* About section */

        setText(".about-section h2", t.aboutTitle);
        setText(".about-section p", t.aboutDescription);

        /* Footer */

        const footer = document.querySelector(".main-footer");

        if (footer) {

            const paragraphs = footer.querySelectorAll("p");

            if (paragraphs[0]) {
                paragraphs[0].textContent = t.footerDescription;
            }

            if (paragraphs[1]) {

                const links = paragraphs[1].querySelectorAll("a");

                const footerKeys = [
                    "aboutUs",
                    "contact",
                    "privacy",
                    "terms"
                ];

                links.forEach(function (link, index) {

                    if (t[footerKeys[index]]) {
                        link.textContent = t[footerKeys[index]];
                    }

                });

            }

            if (paragraphs[2]) {

                paragraphs[2].textContent =
                    "© " +
                    new Date().getFullYear() +
                    " Farwa World. " +
                    t.rights;

            }

        }

        document.documentElement.lang = currentLanguage;
        document.documentElement.dir = getDirection(currentLanguage);

    }

    /* =====================================
       APPLY LANGUAGE
    ===================================== */

    function applyLanguage(language) {

        const code = String(language || "")
            .toLowerCase()
            .trim();

        if (!LANGUAGES.includes(code)) {
            console.warn("Unsupported language:", code);
            return false;
        }

        currentLanguage = code;

        try {
            localStorage.setItem(STORAGE_KEY, code);
        } catch (error) {
            console.warn("Language preference could not be saved.");
        }

        translatePage();

        window.dispatchEvent(
            new CustomEvent(EVENT_NAME, {
                detail: {
                    language: code,
                    direction: getDirection(code)
                }
            })
        );

        return true;
    }

    /* =====================================
       INITIALIZE
    ===================================== */

    function initialize() {

        let saved = "en";

        try {
            saved = localStorage.getItem(STORAGE_KEY) || "en";
        } catch (error) {
            saved = "en";
        }

        if (!LANGUAGES.includes(saved)) {
            saved = "en";
        }

        applyLanguage(saved);

    }

    /* =====================================
       PUBLIC API
    ===================================== */

    const languageAPI = {

        initialize: initialize,
        init: initialize,

        set: applyLanguage,
        setLanguage: applyLanguage,
        applyLanguage: applyLanguage,

        get: function () {
            return currentLanguage;
        },

        getLanguage: function () {
            return currentLanguage;
        },

        getDirection: getDirection,

        getSupportedLanguages: function () {
            return LANGUAGES.slice();
        },

        getLanguages: function () {
            return LANGUAGES.map(function (code) {
                return {
                    code: code,
                    name: LANGUAGE_NAMES[code]
                };
            });
        }

    };

    window.FARWA_LANGUAGE = languageAPI;
    window.FarwaLanguageManager = languageAPI;

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initialize
        );

    } else {

        initialize();

    }

})();
