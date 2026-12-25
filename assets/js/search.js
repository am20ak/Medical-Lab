import { db } from "../../firebase/firebase-config.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { CONTENT_COLLECTIONS } from "../../firebase/firestore.js";

const COL_TO_ROUTE = {
  specimens: "specimens",
  tubes: "tubes",
  manual_tools: "manual-tools",
  equipment: "equipment",
  tests: "tests",
  safety: "safety"
};

let cache = { timestamp: 0, items: [] };
const CACHE_TTL_MS = 15000;

export function invalidateSearchCache() {
  cache = { timestamp: 0, items: [] };
}

export async function searchEncyclopedia(keyword = "", { forceRefresh = false } = {}) {
  const term = keyword.trim().toLowerCase();
  if (!term) return [];

  const now = Date.now();
  if (forceRefresh || now - cache.timestamp > CACHE_TTL_MS || cache.items.length === 0) {
    const snapshots = await Promise.all(
      CONTENT_COLLECTIONS.map(async (colName) => {
        try {
          const snap = await getDocs(collection(db, colName));
          return { colName, snap };
        } catch {
          return { colName, snap: null };
        }
      })
    );

    const indexed = [];
    for (const { colName, snap } of snapshots) {
      if (!snap) continue;
      snap.docs.forEach((d) => {
        const data = d.data() || {};
        if (data.isDeleted === true) return;

        const haystack = [
          data.nameAr,
          data.nameEn,
          data.scientificTerm,
          data.category,
          data.tubeColor,
          data.additive,
          data.description
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        indexed.push({
          id: d.id,
          collection: colName,
          section: COL_TO_ROUTE[colName] || "dashboard",
          nameAr: data.nameAr || "",
          nameEn: data.nameEn || "",
          scientificTerm: data.scientificTerm || "",
          category: data.category || "",
          haystack
        });
      });
    }

    cache = { timestamp: now, items: indexed };
  }

  return cache.items
    .filter((item) => item.haystack.includes(term))
    .map(({ haystack, ...rest }) => rest);
}
