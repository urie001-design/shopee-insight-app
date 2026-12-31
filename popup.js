const SUPABASE_URL = "https://qwszdpsbqbuczbuvqnvb.supabase.co"
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF3c3pkcHNicWJ1Y3pidXZxbnZiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg2OTQ4ODEsImV4cCI6MjExNDI3MDg4MX0.2W5rNxYPF-Ax9VvT7iv6cVtlrOckxadiWAXSb1qctwY";

document.getElementById("scanBtn").addEventListener("click", async () => {
  const statusEl = document.getElementById("status");
  const btn = document.getElementById("scanBtn");
  btn.disabled = true;
  statusEl.textContent = "Membaca produk di halaman...";

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: scrapeShopeeProducts
    });

    const items = results[0]?.result || [];
    if (items.length === 0) {
      statusEl.textContent = "Tidak ada produk terbaca. Pastikan di halaman pencarian/kategori Shopee & sudah di-scroll.";
      btn.disabled = false;
      return;
    }

    const cleanUrl = SUPABASE_URL.trim().replace(/\/+$/, "");
    statusEl.textContent = `Ditemukan ${items.length} produk. Mengirim ke Supabase...`;

    const res = await fetch(`${cleanUrl}/rest/v1/shopee_insights?on_conflict=product_id`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": SUPABASE_KEY.trim(),
        "Authorization": `Bearer ${SUPABASE_KEY.trim()}`,
        "Prefer": "resolution=merge-duplicates"
      },
      body: JSON.stringify(items)
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Supabase error: ${res.status} - ${errText}`);
    }

    statusEl.textContent = `Sukses! ${items.length} produk tersimpan/terupdate.`;
  } catch (err) {
    statusEl.textContent = "Gagal: " + err.message;
  } finally {
    btn.disabled = false;
  }
});

function scrapeShopeeProducts() {
  const parseSold = (text) => {
    if (!text) return 0;
    const match = text.toLowerCase().match(/([\d.,]+)\s*(rb|jt)?\s*terjual/);
    if (!match) return 0;
    let num = parseFloat(match[1].replace(/\./g, "").replace(",", "."));
    if (match[2] === "rb") num *= 1000;
    if (match[2] === "jt") num *= 1000000;
    return Math.round(num);
  };

  function parseShopeePrice(text) {
  const raw = String(text || "").replace(/\s+/g, " ").trim();
  // Ambil angka pertama setelah "Rp" (untuk rentang "Rp750 - Rp1.610" -> 750)
  const match = raw.match(/Rp\s*([\d.]+)/i);
  if (!match) return 0;
  return Number(match[1].replace(/\./g, "")) || 0;
}

function parseShopeeSold(text) {
  const s = String(text || "").toLowerCase().replace(",", ".").trim();
  const m = s.match(/([\d.]+)\s*(rb|k|jt)?\s*\+?/i);
  if (!m) return 0;
  const num = parseFloat(m[1]);
  if (Number.isNaN(num)) return 0;
  const unit = (m[2] || "").toLowerCase();
  if (unit === "jt") return Math.round(num * 1_000_000);
  if (unit === "rb" || unit === "k") return Math.round(num * 1_000);
  return Math.round(num);
}
  const parsePrice = (text) => {
    if (!text) return 0;
    const digits = text.replace(/[^\d]/g, "");
    return digits ? parseInt(digits, 10) : 0;
  };

  const parseComm = (text) => {
    if (!text) return 0;
    const m = text.match(/(\d+(?:[.,]\d+)?)\s*%/);
    return m ? parseFloat(m[1].replace(",", ".")) : 0;
  };

  const links = document.querySelectorAll('a[href*="-i."]');
  const map = new Map();

  links.forEach((a) => {
    const href = a.href.split("?")[0];
    const idMatch = href.match(/-i\.(\d+\.\d+)/);
    if (!idMatch) return;

    const product_id = idMatch[1];
    if (map.has(product_id)) return;

    const container = a.closest("[data-sqe='item']") || a.parentElement || a;
    const fullText = (container.innerText || a.innerText || "");
    const lines = fullText.split("\n").map((s) => s.trim()).filter(Boolean);

    const title = lines.find((l) => l.length > 12 && !l.startsWith("Rp") && !l.toLowerCase().includes("terjual")) || "Produk Shopee";
    const priceLine = lines.find((l) => l.includes("Rp")) || "";
    const soldLine = lines.find((l) => l.toLowerCase().includes("terjual")) || "";
    const commLine = lines.find((l) => l.toLowerCase().includes("komisi") || (l.includes("%") && l.toLowerCase().includes("rp") === false)) || "";
    const img = container.querySelector("img") || a.querySelector("img");

    map.set(product_id, {
      product_id,
      title,
      price: parsePrice(priceLine),
      sold_count: parseSold(soldLine),
      commission_rate: parseComm(commLine),
      product_url: href,
      image_url: img && img.src && !img.src.startsWith("data:") ? img.src : "",
      updated_at: new Date().toISOString()
    });
  });

  return Array.from(map.values());
}
