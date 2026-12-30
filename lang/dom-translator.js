"use strict";

import { getDirection } from "./config.js";
import { TRANSLATIONS } from "./translations.js";

export function translatePage(language) {
    const lang = TRANSLATIONS[language] || TRANSLATIONS.en;

    if (!lang || !lang.categories) {
        console.error("Translations not found:", language);
        return;
    }

    document.documentElement.lang = language;
    document.documentElement.dir = getDirection(language);

    // Translate category cards
    Object.entries(lang.categories).forEach(([id, translation]) => {
        const card = document.querySelector(
            `[data-category="${id}"], #category-${id}, .category-card[data-id="${id}"]`
        );

        if (!card) return;

        const title = card.querySelector("h2, h3, h4");
        const description = card.querySelector("p");

        if (title) title.textContent = translation[0];
        if (description) description.textContent = translation[1];
    });

    // Translate matching feature sections
    Object.entries(lang.categories).forEach(([id, translation]) => {
        const section = document.getElementById(id);

        if (!section) return;

        const title = section.querySelector("h2, h3, h4");
        const description = section.querySelector("p");

        if (title) title.textContent = translation[0];
        if (description) description.textContent = translation[1];
    });
}
