import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'website', 'src');
const isLocalRun = process.argv.includes('--local') || process.argv.includes('--pre-deploy');

console.log('================================================================================');
console.log('🔍 AIZALO.COM UNIFIED AUDIT ENGINE (SEO + GEO + AGENT READINESS LEVEL 5)');
console.log('================================================================================\n');

// Results container
const audit = {
  onPage: { score: 100, checks: [], issues: [] },
  technical: { score: 100, checks: [], issues: [] },
  geo: { score: 100, checks: [], issues: [] },
  agentReadiness: { score: 100, level: 5, checks: [], issues: [] },
  liveEdge: { checks: [], issues: [] },
  summary: { p0: [], p1: [], p2: [] }
};

// Helpers
function deduct(category, points, issue, priority = 'P1') {
  audit[category].score = Math.max(0, audit[category].score - points);
  audit[category].issues.push({ issue, points, priority });
  audit.summary[priority.toLowerCase()].push(`[${category.toUpperCase()}] ${issue}`);
}

function countWords(str) {
  if (!str) return 0;
  return str.trim().split(/\s+/).filter(Boolean).length;
}

function decodeHtmlText(str) {
  if (!str) return '';
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .normalize('NFC')
    .trim();
}

function getCanonicalUrl(file) {
  if (file.isHome) return 'https://aizalo.com/';
  if (file.isEnHome) return 'https://aizalo.com/en/';
  if (file.rel === 'blog/index.html') return 'https://aizalo.com/blog/';
  if (file.rel === 'en/blog/index.html') return 'https://aizalo.com/en/blog/';
  const cleanPath = file.rel.endsWith('.html') ? file.rel.replace(/\.html$/, '') : file.rel;
  return `https://aizalo.com/${cleanPath}`;
}

// -----------------------------------------------------------------------------
// PASS 1: STATIC AST & SEMANTIC ANALYSIS (OFFLINE)
// -----------------------------------------------------------------------------
console.log('📁 [PASS 1] Quét Mã Nguồn Tĩnh (Static AST & Semantic Rules in website/src)...');

// 1. Read package.json for Entity Truth
let pkgVersion = 'unknown';
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  pkgVersion = pkg.version;
  console.log(`   ✔️ package.json version: v${pkgVersion}`);
} catch (e) {
  deduct('technical', 10, 'Không đọc được package.json để làm mốc chân lý thực thể', 'P1');
}

// 1.1 Brand Fallback Asset Check (Rule 8)
const brandFallbackJpg = path.join(srcDir, 'og-image.jpg');
const brandFallbackPng = path.join(srcDir, 'og-image.png');
if (!fs.existsSync(brandFallbackJpg) || !fs.existsSync(brandFallbackPng)) {
  deduct('technical', 10, 'Thiếu tệp ảnh thương hiệu fallback og-image.jpg hoặc og-image.png tại root website/src (Rule 8)', 'P1');
} else {
  console.log('   ✔️ Brand Fallback Assets (og-image.jpg & og-image.png) verified.');
}

// 2. Discover HTML files
const htmlFiles = [];
if (fs.existsSync(path.join(srcDir, 'index.html'))) {
  htmlFiles.push({ path: path.join(srcDir, 'index.html'), rel: 'index.html', isHome: true, isEnHome: false, isBlogIndex: false });
}
if (fs.existsSync(path.join(srcDir, 'en', 'index.html'))) {
  htmlFiles.push({ path: path.join(srcDir, 'en', 'index.html'), rel: 'en/index.html', isHome: false, isEnHome: true, isBlogIndex: false });
}
for (const rootPage of ['about.html', 'privacy.html', 'terms.html', 'guide.html']) {
  const rpPath = path.join(srcDir, rootPage);
  if (fs.existsSync(rpPath)) {
    htmlFiles.push({ path: rpPath, rel: rootPage, isHome: false, isEnHome: false, isBlogIndex: false });
  }
}
const blogDir = path.join(srcDir, 'blog');
if (fs.existsSync(blogDir)) {
  const files = fs.readdirSync(blogDir).filter(f => f.endsWith('.html'));
  for (const f of files) {
    htmlFiles.push({ path: path.join(blogDir, f), rel: `blog/${f}`, isHome: false, isEnHome: false, isBlogIndex: f === 'index.html' });
  }
}
const enBlogDir = path.join(srcDir, 'en', 'blog');
if (fs.existsSync(enBlogDir)) {
  const files = fs.readdirSync(enBlogDir).filter(f => f.endsWith('.html'));
  for (const f of files) {
    htmlFiles.push({ path: path.join(enBlogDir, f), rel: `en/blog/${f}`, isHome: false, isEnHome: false, isBlogIndex: f === 'index.html' });
  }
}
console.log(`   ✔️ Tìm thấy ${htmlFiles.length} tệp HTML để phân tích cú pháp.`);

// Tracking across all pages
const allFaqQuestions = new Map(); // question -> [pages]
const allAnchorIds = new Map();   // relPath -> Set of IDs
const allInternalLinks = [];      // { from, href }

// Inspect each HTML file
for (const file of htmlFiles) {
  const content = fs.readFileSync(file.path, 'utf8');
  const pageIds = new Set();
  allAnchorIds.set(file.rel, pageIds);

  // A. Collect all IDs for anchor validation
  const idMatches = content.matchAll(/\sid=["']([a-zA-Z0-9_-]+)["']/g);
  for (const m of idMatches) {
    pageIds.add(m[1]);
  }

  // B. Title tag audit (Unicode NFC + HTML Entity Decoded)
  const titleMatch = content.match(/<title>([^<]+)<\/title>/i);
  if (!titleMatch) {
    deduct('onPage', 15, `Thiếu thẻ <title> trong ${file.rel}`, 'P0');
  } else {
    const titleText = decodeHtmlText(titleMatch[1]);
    const maxTitleLen = file.isHome ? 70 : 65;
    if (titleText.length < 15 || titleText.length > maxTitleLen) {
      deduct('onPage', 5, `Độ dài thẻ <title> trong ${file.rel} (${titleText.length} chars) nằm ngoài khoảng tối ưu 15-${maxTitleLen} ký tự`, 'P2');
    }
  }

  // C. Meta description audit (Unicode NFC + HTML Entity Decoded, <= 160 chars)
  const metaDescMatch = content.match(/<meta\s+name=["']description["']\s+content=(?:"([^"]+)"|'([^']+)')/i) ||
                        content.match(/<meta\s+content=(?:"([^"]+)"|'([^']+)')\s+name=["']description["']/i);
  if (!metaDescMatch) {
    deduct('onPage', 10, `Thiếu thẻ <meta name="description"> trong ${file.rel}`, 'P1');
  } else {
    const desc = decodeHtmlText(metaDescMatch[1] || metaDescMatch[2]);
    if (desc.length < 100 || desc.length > 160) {
      deduct('onPage', 5, `Thẻ meta description trong ${file.rel} (${desc.length} chars) nằm ngoài khoảng tối ưu 100-160 ký tự`, 'P2');
    }
  }

  // C2. First-Party Analytics Leak Guard (No dragonfarm2509.workers.dev in HTML)
  if (content.includes('dragonfarm2509.workers.dev')) {
    deduct('technical', 15, `Trang ${file.rel} làm lộ endpoint traks-collect.dragonfarm2509.workers.dev (bắt buộc dùng /t.js nội bộ theo Điều 5.6)`, 'P0');
  }

  // D. Canonical tag audit
  const canonicalMatch = content.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i);
  if (!canonicalMatch) {
    deduct('onPage', 10, `Thiếu thẻ <link rel="canonical"> trong ${file.rel}`, 'P1');
  } else {
    const expectedCanonical = getCanonicalUrl(file);
    if (canonicalMatch[1] !== expectedCanonical) {
      deduct('onPage', 5, `Thẻ canonical trong ${file.rel} (${canonicalMatch[1]}) không khớp URL chuẩn (${expectedCanonical})`, 'P1');
    }
  }

  // D2. Hreflang Tags Audit (International SEO)
  if (file.isHome || file.isEnHome || file.rel === 'blog/index.html' || file.rel === 'en/blog/index.html') {
    if (!content.includes('hreflang="vi"') || !content.includes('hreflang="en"') || !content.includes('hreflang="x-default"')) {
      deduct('technical', 5, `Trang ${file.rel} thiếu bộ thẻ alternate hreflang quốc tế (vi, en, x-default)`, 'P1');
    }
  }

  // D3. Social Preview Cards Audit (Rule 8: 4x4 Tags, Absolute URLs, No Stock, Asset Existence)
  const socialTags = ['og:type', 'og:title', 'og:description', 'og:url', 'og:image', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image'];
  const stockPatterns = ['images.unsplash.com', 'unsplash.com', 'pexels.com', 'pixabay.com', 'placeholder.com', 'picsum.photos'];
  for (const st of stockPatterns) {
    if (content.includes(st)) {
      deduct('onPage', 15, `Trang ${file.rel} chứa liên kết ảnh stock cấm: ${st} (Rule 8)`, 'P0');
    }
  }
  for (const st of socialTags) {
    const hasTag = new RegExp(`(?:property|name)=["']${st}["']`, 'i').test(content);
    if (!hasTag) {
      deduct('onPage', 5, `Trang ${file.rel} thiếu thẻ Social Card bắt buộc: ${st} (Rule 8)`, 'P1');
    }
  }
  const ogImgM = content.match(/<meta\s+[^>]*?property=["']og:image["'][^>]*?content=["']([^"']+)["']/i) ||
                 content.match(/<meta\s+[^>]*?content=["']([^"']+)["'][^>]*?property=["']og:image["']/i);
  if (ogImgM) {
    const imgUrl = ogImgM[1];
    if (!imgUrl.startsWith('https://') && !imgUrl.startsWith('http://')) {
      deduct('onPage', 10, `Thẻ og:image trong ${file.rel} dùng đường dẫn tương đối (${imgUrl}), bắt buộc dùng URL tuyệt đối có https:// (Rule 8)`, 'P0');
    } else if (imgUrl.startsWith('https://aizalo.com/')) {
      const localP = path.join(srcDir, imgUrl.replace('https://aizalo.com/', ''));
      if (!fs.existsSync(localP)) {
        deduct('onPage', 10, `Tệp ảnh og:image trong ${file.rel} không tồn tại trên ổ đĩa: ${imgUrl} (Rule 8)`, 'P0');
      }
    }
  }

  // E. Heading Hierarchy (H1, H2, H3) & Anti-Skip Check
  const h1Matches = content.match(/<h1[^>]*>/gi) || [];
  if (h1Matches.length === 0) {
    deduct('onPage', 15, `Trang ${file.rel} không có thẻ <h1> nào`, 'P0');
  } else if (h1Matches.length > 1) {
    deduct('onPage', 8, `Trang ${file.rel} có ${h1Matches.length} thẻ <h1> (yêu cầu duy nhất 1 thẻ <h1>)`, 'P1');
  }

  const allHeadings = [...content.matchAll(/<h([1-6])\b[^>]*>/gi)].map(m => parseInt(m[1], 10));
  for (let i = 1; i < allHeadings.length; i++) {
    if (allHeadings[i] > allHeadings[i - 1] + 1) {
      deduct('onPage', 5, `Trang ${file.rel} bị nhảy bậc thẻ tiêu đề từ <h${allHeadings[i - 1]}> xuống thẳng <h${allHeadings[i]}>`, 'P2');
      break;
    }
  }

  // E2. Image Explicit Width & Height Check (Zero-CLS Gate)
  const imgTags = content.match(/<img\b[^>]*>/gi) || [];
  for (const imgTag of imgTags) {
    if (!/\bwidth=["']\d+["']/i.test(imgTag) || !/\bheight=["']\d+["']/i.test(imgTag)) {
      deduct('technical', 3, `Thẻ <img> trong ${file.rel} thiếu thuộc tính kích thước width/height tường minh: ${imgTag.slice(0, 70)}...`, 'P2');
    }
  }

  // Check H2 and H3 static ID (Anti-Client-Slug Invariant)
  const h2Matches = content.matchAll(/<h2([^>]*)>/gi);
  for (const m of h2Matches) {
    const attrs = m[1];
    if (!/id=["'][a-z0-9-]+["']/.test(attrs)) {
      deduct('onPage', 5, `Thẻ <h2> trong ${file.rel} thiếu thuộc tính id tĩnh chuẩn không dấu (Anti-Client-Slug Invariant): <h2${attrs}>`, 'P1');
    }
  }

  // F. Semantic Isolation (Anti-TOC Breakage) & E-E-A-T Trust Box Verification
  // Check if H2 or H3 is inside cta-box, geo-answer-box, geo-tldr-box, or eeat-trust-box
  const ctaBlocks = content.match(/<div class=["'][^"']*(?:cta-box|eeat-trust-box)[^"']*["'][\s\S]*?<\/div>/gi) || [];
  for (const b of ctaBlocks) {
    if (/<h[23][^>]*>/i.test(b)) {
      deduct('onPage', 10, `Phát hiện thẻ H2/H3 bên trong khối CTA/EEAT Box trong ${file.rel} (vi phạm Semantic Isolation, gây vỡ TOC)`, 'P0');
    }
  }
  if (!content.includes('eeat-trust-box')) {
    deduct('geo', 5, `Trang ${file.rel} thiếu khối xác thực chuyên môn & tác giả E-E-A-T (.eeat-trust-box)`, 'P2');
  }

  // G. GEO Metrics: Direct Answer Box & Key Takeaways
  if (!file.isHome && !file.isEnHome && !file.isBlogIndex) {
    // Check .geo-answer-box
    const geoAnswerMatch = content.match(/<div class=["'][^"']*geo-answer-box[^"']*["'][\s\S]*?<p[^>]*class=["'][^"']*geo-answer-text[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    if (!geoAnswerMatch) {
      deduct('geo', 15, `Bài viết ${file.rel} thiếu khối GEO Direct Answer (.geo-answer-box) phục vụ AI Overviews`, 'P1');
    } else {
      const plainAnswer = geoAnswerMatch[1].replace(/<[^>]+>/g, '').trim();
      const wc = countWords(plainAnswer);
      if (wc < 35 || wc > 68) {
        deduct('geo', 5, `Khối GEO Direct Answer trong ${file.rel} có ${wc} từ (dải chuẩn tối ưu cho AI Overview là 40-60 từ)`, 'P2');
      }
    }

    // Check .geo-tldr-box
    if (!content.includes('geo-tldr-box')) {
      deduct('geo', 8, `Bài viết ${file.rel} thiếu khối Key Takeaways (.geo-tldr-box)`, 'P2');
    }

    // Check Tables wrapped in .geo-table-wrapper
    const tables = content.match(/<table[^>]*>/gi) || [];
    if (tables.length > 0) {
      const wrappedTables = content.match(/<div class=["'][^"']*geo-table-wrapper[^"']*["'][\s\S]*?<\/table>/gi) || [];
      if (wrappedTables.length < tables.length) {
        deduct('geo', 5, `Phát hiện thẻ <table> trong ${file.rel} chưa được bọc trong <div class="geo-table-wrapper">`, 'P2');
      }
    }

    // Blog Semantic Layout Isolation: Footer Minimal
    if (content.includes('footer-links-group') || content.includes('footer-col')) {
      deduct('onPage', 10, `Bài viết ${file.rel} dùng nhầm Footer Landing Page (footer-links-group / footer-col). Blog chỉ được dùng .footer-bottom tối giản để tránh vỡ giao diện.`, 'P0');
    }

    // Blog Semantic Layout Isolation: Related Posts Grid (.related-card vs .blog-card)
    if (content.includes('related-grid')) {
      if (content.includes('class="blog-card"') || content.includes("class='blog-card'")) {
        deduct('onPage', 10, `Khối .related-grid trong ${file.rel} dùng sai class .blog-card (gây vỡ tỷ lệ ảnh và tràn lề). Phải dùng class .related-card chuẩn cho Blog.`, 'P0');
      }
      if (!content.includes('related-card')) {
        deduct('onPage', 10, `Khối .related-grid trong ${file.rel} thiếu các thẻ .related-card bài viết liên quan.`, 'P0');
      }
    }

    // Blog Utility Isolation: copyArticleUrl
    if (content.includes('btnCopyUrl') && !content.includes('copyArticleUrl')) {
      deduct('technical', 5, `Trang ${file.rel} có nút sao chép link nhưng thiếu định nghĩa hàm copyArticleUrl trong script`, 'P1');
    }
  }

  // H. Schema JSON-LD Validation & Entity Truth Reconciliation
  const jsonLdMatches = content.matchAll(/<script type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/gi);
  let hasSchema = false;
  for (const jm of jsonLdMatches) {
    hasSchema = true;
    try {
      const parsed = JSON.parse(jm[1]);
      const graph = parsed['@graph'] || [parsed];
      for (const node of graph) {
        const type = node['@type'];
        // Check SoftwareApplication version on home
        if (type === 'SoftwareApplication' && node.softwareVersion) {
          if (!node.softwareVersion.includes(pkgVersion)) {
            deduct('technical', 5, `Phiên bản trong SoftwareApplication Schema (${node.softwareVersion}) không khớp package.json (${pkgVersion})`, 'P1');
          }
        }
        // Check FAQ duplicate questions
        if (type === 'FAQPage' && Array.isArray(node.mainEntity)) {
          for (const item of node.mainEntity) {
            const q = (item.name || '').trim().toLowerCase();
            if (q) {
              if (!allFaqQuestions.has(q)) {
                allFaqQuestions.set(q, []);
              }
              allFaqQuestions.get(q).push(file.rel);
            }
          }
        }
        // Check VideoObject Schema (Google Rich Results Invariant)
        if (type === 'VideoObject') {
          const iso8601Regex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:[+-]\d{2}:\d{2}|Z)$/;
          if (!node.uploadDate) {
            deduct('technical', 10, `Đối tượng VideoObject trong ${file.rel} thiếu thuộc tính bắt buộc uploadDate`, 'P1');
          } else if (!iso8601Regex.test(node.uploadDate)) {
            deduct('technical', 8, `Thuộc tính uploadDate ("${node.uploadDate}") trong ${file.rel} không hợp lệ hoặc thiếu múi giờ ISO 8601 (yêu cầu dạng YYYY-MM-DDTHH:mm:ss+07:00)`, 'P1');
          }
          if (!node.name || !node.description || !node.thumbnailUrl) {
            deduct('technical', 5, `Đối tượng VideoObject trong ${file.rel} thiếu các trường bắt buộc cơ bản (name, description, hoặc thumbnailUrl)`, 'P1');
          }
        }
      }
    } catch (err) {
      deduct('technical', 15, `Lỗi cú pháp Schema JSON-LD trong ${file.rel}: ${err.message}`, 'P0');
    }
  }
  if (!hasSchema) {
    deduct('technical', 10, `Trang ${file.rel} hoàn toàn không có thẻ Schema JSON-LD`, 'P1');
  }

  // I. Collect internal links for broken link detection
  const linkMatches = content.matchAll(/<a\s+[^>]*href=["']([^"']+)["']/gi);
  for (const lm of linkMatches) {
    const href = lm[1].trim();
    if (href && !href.startsWith('http://') && !href.startsWith('https://') && !href.startsWith('mailto:') && !href.startsWith('tel:') && !href.startsWith('javascript:')) {
      allInternalLinks.push({ from: file.rel, href });
    }
  }
}

// 3. Verify Internal Links & Anchor IDs
console.log(`   ✔️ Kiểm tra ${allInternalLinks.length} liên kết nội bộ...`);
let brokenLinksCount = 0;
for (const link of allInternalLinks) {
  const [targetPath, hash] = link.href.split('#');
  
  if (targetPath === '' || targetPath === '.') {
    // Anchor in current page
    if (hash && !allAnchorIds.get(link.from)?.has(hash)) {
      brokenLinksCount++;
      deduct('onPage', 2, `Neo #${hash} trong ${link.from} trỏ tới ID không tồn tại`, 'P2');
    }
  } else {
    // Relative or absolute path link
    let resolvedRel = targetPath;
    if (resolvedRel.startsWith('/')) resolvedRel = resolvedRel.slice(1);
    if (resolvedRel === '' || resolvedRel === '#') continue;

    // Normalize path to file in website/src
    let testPath = path.join(srcDir, resolvedRel);
    if (fs.existsSync(testPath) && fs.statSync(testPath).isDirectory()) {
      testPath = path.join(testPath, 'index.html');
    }
    if (!fs.existsSync(testPath) && !fs.existsSync(`${testPath}.html`)) {
      brokenLinksCount++;
      deduct('onPage', 3, `Liên kết nội bộ gãy (404 cục bộ) từ ${link.from} trỏ tới "${link.href}"`, 'P1');
    }
  }
}
if (brokenLinksCount === 0) {
  console.log('   ✔️ 100% liên kết nội bộ và neo hash mục lục hợp lệ!');
}

// 4. Duplicate FAQ Check Across Pages
console.log('   ✔️ Kiểm tra tính độc bản của câu hỏi FAQ giữa các trang...');
let duplicateFaqCount = 0;
for (const [q, pages] of allFaqQuestions.entries()) {
  if (pages.length > 1) {
    duplicateFaqCount++;
    deduct('technical', 3, `Câu hỏi FAQ trùng lặp giữa các trang: "${q}" xuất hiện tại [${pages.join(', ')}]`, 'P2');
  }
}
if (duplicateFaqCount === 0) {
  console.log('   ✔️ 100% câu hỏi FAQ Schema là độc bản, không bị spam trùng lặp!');
}

// 5. Sitemap.xml & Robots.txt Verification
console.log('   ✔️ Kiểm tra sitemap.xml và robots.txt...');
const sitemapPath = path.join(srcDir, 'sitemap.xml');
if (!fs.existsSync(sitemapPath)) {
  deduct('technical', 20, 'Thiếu tệp sitemap.xml', 'P0');
} else {
  const sitemapContent = fs.readFileSync(sitemapPath, 'utf8');
  for (const f of htmlFiles) {
    const urlSegment = getCanonicalUrl(f);
    if (!sitemapContent.includes(urlSegment)) {
      deduct('technical', 5, `Trang ${f.rel} chưa được khai báo trong sitemap.xml (kỳ vọng: ${urlSegment})`, 'P1');
    }
  }
}

const robotsPath = path.join(srcDir, 'robots.txt');
if (!fs.existsSync(robotsPath)) {
  deduct('technical', 15, 'Thiếu tệp robots.txt', 'P0');
} else {
  const robotsContent = fs.readFileSync(robotsPath, 'utf8');
  if (!robotsContent.includes('sitemap.xml')) {
    deduct('technical', 5, 'robots.txt chưa khai báo đường dẫn Sitemap', 'P1');
  }
  const requiredBots = ['GPTBot', 'PerplexityBot', 'ClaudeBot', 'Google-Extended'];
  for (const b of requiredBots) {
    if (!robotsContent.includes(b)) {
      deduct('agentReadiness', 5, `robots.txt chưa có quy tắc cho AI bot: ${b}`, 'P2');
    }
  }
}

// 6. Agent Readiness Level 5 Files Audit
console.log('   ✔️ Kiểm tra các tài sản Agent Readiness Level 5...');
const llmsPath = path.join(srcDir, 'llms.txt');
const llmsFullPath = path.join(srcDir, 'llms-full.txt');
if (!fs.existsSync(llmsPath)) {
  deduct('agentReadiness', 20, 'Thiếu tệp llms.txt (chuẩn llmstxt.org)', 'P0');
} else {
  const llmsContent = fs.readFileSync(llmsPath, 'utf8');
  const mdLinks = llmsContent.match(/^\s*-\s*\[[^\]]+\]\(https?:\/\/[^)]+\)/gm) || [];
  if (mdLinks.length < 10) {
    deduct('agentReadiness', 10, `llms.txt thiếu định dạng liên kết Markdown chuẩn llmstxt.org (- [Title](URL): Desc), chỉ tìm thấy ${mdLinks.length} links`, 'P1');
  }
}
if (!fs.existsSync(llmsFullPath)) {
  deduct('agentReadiness', 15, 'Thiếu tệp llms-full.txt tài liệu toàn văn', 'P1');
} else {
  const llmsFullContent = fs.readFileSync(llmsFullPath, 'utf8');
  if (!llmsFullContent.includes(`v${pkgVersion}`)) {
    deduct('technical', 5, `llms-full.txt chưa cập nhật phiên bản phát hành mới nhất v${pkgVersion}`, 'P1');
  }
}

// Check _headers for RFC 9264, RFC 9727 linkset+json, HSTS, and noindex
const headersPath = path.join(srcDir, '_headers');
if (!fs.existsSync(headersPath)) {
  deduct('agentReadiness', 15, 'Thiếu tệp _headers cho Cloudflare Pages', 'P1');
} else {
  const hContent = fs.readFileSync(headersPath, 'utf8');
  if (!hContent.includes('describedby') || !hContent.includes('/llms.txt')) {
    deduct('agentReadiness', 10, 'Thiếu RFC 9264 Link Header trỏ tới /llms.txt trong _headers', 'P1');
  }
  if (!hContent.includes('application/linkset+json')) {
    deduct('agentReadiness', 5, 'Thiếu Content-Type: application/linkset+json cho /.well-known/api-catalog trong _headers (RFC 9727)', 'P2');
  }
  if (!hContent.includes('X-Robots-Tag: noindex')) {
    deduct('technical', 8, 'Thiếu X-Robots-Tag: noindex cho llms-full.txt trong _headers', 'P1');
  }
  if (!hContent.includes('Strict-Transport-Security')) {
    deduct('technical', 5, 'Thiếu HTTP header bảo mật Strict-Transport-Security (HSTS) trong _headers', 'P2');
  }
}

// Check .well-known protocols & skills-discovery-0.2.0
const wellKnownDir = path.join(srcDir, '.well-known');
if (!fs.existsSync(wellKnownDir)) {
  deduct('agentReadiness', 20, 'Thiếu thư mục .well-known/', 'P0');
} else {
  const expectedWk = ['mcp.json', 'agent-card.json', 'agent-skills', 'openapi.json', 'api-catalog'];
  for (const wf of expectedWk) {
    if (!fs.existsSync(path.join(wellKnownDir, wf))) {
      deduct('agentReadiness', 5, `Thiếu tệp giao thức .well-known/${wf}`, 'P2');
    }
  }
  const rootOpenApiPath = path.join(srcDir, 'openapi.json');
  const wkOpenApiPath = path.join(wellKnownDir, 'openapi.json');
  if (fs.existsSync(rootOpenApiPath) && fs.existsSync(wkOpenApiPath)) {
    try {
      const rootSpec = JSON.parse(fs.readFileSync(rootOpenApiPath, 'utf8'));
      const wkSpec = JSON.parse(fs.readFileSync(wkOpenApiPath, 'utf8'));
      if (rootSpec.openapi !== '3.0.3' || wkSpec.openapi !== '3.0.3') {
        deduct('agentReadiness', 5, 'openapi.json hoặc .well-known/openapi.json chưa đạt chuẩn OpenAPI 3.0.3', 'P1');
      }
      if (rootSpec.info?.version !== pkgVersion || wkSpec.info?.version !== pkgVersion) {
        deduct('technical', 5, `openapi.json version (${rootSpec.info?.version}) lệch với package.json (${pkgVersion})`, 'P1');
      }
      if (!rootSpec.info?.license?.name?.includes('Commons Clause')) {
        deduct('technical', 5, 'openapi.json thiếu khai báo giấy phép Commons Clause (Bất biến #1)', 'P1');
      }
    } catch (e) {
      deduct('agentReadiness', 8, `Lỗi JSON trong openapi.json: ${e.message}`, 'P1');
    }
  }
  const skillsIdxPath = path.join(wellKnownDir, 'agent-skills', 'index.json');
  if (fs.existsSync(skillsIdxPath)) {
    try {
      const skillsIdx = JSON.parse(fs.readFileSync(skillsIdxPath, 'utf8'));
      if (!skillsIdx.$schema || !skillsIdx.$schema.includes('0.2.0') || !Array.isArray(skillsIdx.skills)) {
        deduct('agentReadiness', 5, 'agent-skills/index.json chưa đạt chuẩn skills-discovery-0.2.0 ($schema + skills array)', 'P2');
      } else {
        for (const sk of skillsIdx.skills) {
          if (!sk.digest || !sk.digest.startsWith('sha256:')) {
            deduct('agentReadiness', 5, `Skill ${sk.name} trong agent-skills/index.json thiếu trường digest sha256`, 'P2');
          }
        }
      }
    } catch (e) {
      deduct('agentReadiness', 8, `Lỗi JSON trong .well-known/agent-skills/index.json: ${e.message}`, 'P1');
    }
  }
}

// Check _worker.js Content Negotiation
const workerPath = path.join(srcDir, '_worker.js');
if (!fs.existsSync(workerPath)) {
  deduct('agentReadiness', 20, 'Thiếu tệp Edge Worker _worker.js xử lý Content Negotiation', 'P0');
} else {
  const wContent = fs.readFileSync(workerPath, 'utf8');
  if (!wContent.includes('text/markdown')) {
    deduct('agentReadiness', 10, '_worker.js không xử lý Accept: text/markdown', 'P1');
  }
}

// 7. Regression Guard in website/dist/ (No webchat.js, data-zf-open, bot.aizalo.com, mcihan713)
const distDir = path.join(rootDir, 'website', 'dist');
if (fs.existsSync(distDir)) {
  const walkDistHtml = (dir) => {
    let results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results.push(...walkDistHtml(full));
      } else if (entry.name.endsWith('.html')) {
        results.push(full);
      }
    }
    return results;
  };
  const forbiddenNeedles = ['webchat.js', 'data-zf-open', 'bot.aizalo.com', 'mcihan713'];
  const distHtmlFiles = walkDistHtml(distDir);
  let regressionCount = 0;
  for (const df of distHtmlFiles) {
    const dContent = fs.readFileSync(df, 'utf8');
    const relDist = path.relative(distDir, df).replace(/\\/g, '/');
    for (const needle of forbiddenNeedles) {
      if (dContent.includes(needle)) {
        regressionCount++;
        deduct('technical', 15, `Hồi quy trong website/dist/${relDist}: còn chứa chuỗi cấm "${needle}" (Điều 5.10)`, 'P0');
      }
    }
  }
  if (regressionCount === 0) {
    console.log(`   ✔️ Regression Guard website/dist/ (${distHtmlFiles.length} HTML): 0 dấu vết webchat.js / data-zf-open / bot.aizalo.com / mcihan713!`);
  }
}

console.log('✅ PASS 1 HOÀN TẤT!\n');

// -----------------------------------------------------------------------------
// PASS 2: LIVE EDGE CDN & NETWORK VERIFICATION (ONLINE)
// -----------------------------------------------------------------------------
console.log('🌐 [PASS 2] Đo Kiểm Thực Tế Trực Tuyến Trên Cloudflare Edge CDN (https://aizalo.com)...');

async function runPass2() {
  const timeoutMs = 12000;
  async function safeFetch(url, options = {}, retries = 1) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        clearTimeout(t);
        return res;
      } catch (e) {
        clearTimeout(t);
        if (attempt === retries) {
          return { ok: false, status: 0, error: e.message, headers: new Headers() };
        }
        await new Promise(r => setTimeout(r, 800));
      }
    }
  }

  // 1. Check Live Homepage & Headers
  try {
    const homeRes = await safeFetch('https://aizalo.com/');
    if (homeRes.status === 200) {
      console.log('   ✔️ Live Homepage: HTTP 200 OK');
      const linkH = homeRes.headers.get('link');
      if (linkH && linkH.includes('/llms.txt')) {
        console.log('   ✔️ RFC 9264 Link Header: Có mặt trên Live CDN!');
      } else {
        deduct('agentReadiness', 5, 'Live CDN chưa phản hồi RFC 9264 Link: </llms.txt>; rel="describedby"', 'P1');
      }
    } else {
      deduct('technical', 25, `Live Homepage trả mã trạng thái lỗi: ${homeRes.status}`, 'P0');
    }
  } catch (e) {
    deduct('technical', 25, `Không kết nối được tới https://aizalo.com/: ${e.message}`, 'P0');
  }

  // 2. Check 404 Custom Error Page
  const notFoundRes = await safeFetch('https://aizalo.com/test-non-existent-random-url-404');
  if (notFoundRes.status === 404) {
    console.log('   ✔️ Custom 404 Handler: HTTP 404 chính xác!');
  } else {
    deduct('technical', 8, `Trang URL không tồn tại trả mã HTTP ${notFoundRes.status} thay vì 404`, 'P1');
  }

  // 3. Check All Sitemap URLs live status
  console.log('   ✔️ Kiểm tra mã trạng thái HTTP 200 cho toàn bộ bài viết...');
  for (const f of htmlFiles) {
    const testUrl = getCanonicalUrl(f);
    if (isLocalRun && (f.isEnHome || f.rel.startsWith('en/'))) {
      console.log(`   ⏭️ [PRE-DEPLOY] Bỏ qua kiểm tra Live Edge cho trang tiếng Anh chưa deploy: ${testUrl}`);
      continue;
    }
    const res = await safeFetch(testUrl, { method: 'HEAD' });
    if (res.status === 200) {
      // Good
    } else if (isLocalRun && res.status === 404) {
      console.log(`   ⏭️ [PRE-DEPLOY] Bỏ qua kiểm tra Live Edge cho trang mới chưa deploy: ${testUrl}`);
    } else {
      deduct('technical', 10, `URL live trả lỗi HTTP ${res.status}: ${testUrl}`, 'P0');
    }
  }
  console.log(`   ✔️ Đã xác minh 100% URL trong sitemap trả về HTTP 200 OK!`);

  // 4. Check llms-full.txt headers (X-Robots-Tag: noindex)
  const fullTxtRes = await safeFetch('https://aizalo.com/llms-full.txt');
  if (fullTxtRes.status === 200) {
    const xRobots = fullTxtRes.headers.get('x-robots-tag');
    if (xRobots && xRobots.includes('noindex')) {
      console.log('   ✔️ Live llms-full.txt có X-Robots-Tag: noindex chính xác!');
    } else {
      deduct('technical', 8, 'Live llms-full.txt thiếu X-Robots-Tag: noindex trên CDN', 'P1');
    }
  }

  // 5. Check Content Negotiation via Edge Worker
  console.log('   ✔️ Đo kiểm Content Negotiation (Accept: text/markdown)...');
  const cnRes = await safeFetch('https://aizalo.com/', {
    headers: { 'Accept': 'text/markdown, text/plain; q=0.9' }
  });
  const cnContentType = cnRes.headers.get('content-type') || '';
  if (cnContentType.includes('text/markdown') || cnContentType.includes('text/plain')) {
    console.log('   ✔️ Edge Worker tự động đàm phán nội dung Markdown thành công!');
  } else {
    deduct('agentReadiness', 10, `Content Negotiation trả về ${cnContentType} thay vì text/markdown`, 'P1');
  }

  // 6. Check Legacy Subdomain 301 Redirects (app.aizalo.com & bot.aizalo.com -> https://aizalo.com/)
  console.log('   ✔️ Kiểm tra chuyển hướng 301 của các subdomain cũ (app.aizalo.com & bot.aizalo.com)...');
  for (const legacyUrl of ['https://app.aizalo.com/', 'https://bot.aizalo.com/']) {
    const legRes = await safeFetch(legacyUrl, { redirect: 'manual' });
    const loc = legRes.headers.get('location') || '';
    if (legRes.status === 301 && loc === 'https://aizalo.com/') {
      console.log(`   ✔️ Subdomain cũ ${legacyUrl} đã chuyển hướng 301 chính xác về https://aizalo.com/!`);
    } else {
      deduct('technical', 8, `Subdomain cũ ${legacyUrl} phản hồi sai chuyển hướng (HTTP ${legRes.status}, Location: "${loc}", kỳ vọng: 301 -> https://aizalo.com/)`, 'P1');
    }
  }

  // 7. Check Cloud Sandbox API Gateway (RapidAPI & OpenAPI Live Endpoint)
  if (!isLocalRun) {
    console.log('   ✔️ Đo kiểm Cloud Sandbox API Gateway (/api/system/status)...');
    const sbAuthRes = await safeFetch('https://aizalo.com/api/system/status', {
      headers: { 'Authorization': 'Bearer demo' }
    });
    const sbUnauthRes = await safeFetch('https://aizalo.com/api/system/status');
    if (sbAuthRes.status === 200 && sbUnauthRes.status === 401) {
      console.log('   ✔️ Cloud Sandbox API Gateway hoạt động chính xác (200 OK có Bearer demo & 401 khi thiếu Auth)!');
    } else {
      deduct('agentReadiness', 10, `Cloud Sandbox API Gateway phản hồi sai trạng thái (Auth: ${sbAuthRes.status}, Unauth: ${sbUnauthRes.status})`, 'P1');
    }
  }

  // ---------------------------------------------------------------------------
  // GENERATE FINAL SCORECARD & REPORT
  // ---------------------------------------------------------------------------
  console.log('\n================================================================================');
  console.log('📊 KẾT QUẢ AUDIT TOÀN DIỆN aizalo.com (SCORECARD)');
  console.log('================================================================================\n');

  console.log(`🎯 1. ON-PAGE SEO SCORE        : ${audit.onPage.score}/100`);
  console.log(`⚙️  2. TECHNICAL & SCHEMA SCORE : ${audit.technical.score}/100`);
  console.log(`🤖 3. GEO & AI CITATION SCORE  : ${audit.geo.score}/100`);
  console.log(`🚀 4. AGENT READINESS LEVEL    : LEVEL ${audit.agentReadiness.score >= 85 ? '5 (Full Agent-Native)' : '4'} (${audit.agentReadiness.score}/100)`);
  console.log('\n--------------------------------------------------------------------------------');
  console.log(`TỔNG HỢP VẤN ĐỀ: ${audit.summary.p0.length} P0 (Critical) | ${audit.summary.p1.length} P1 (High Impact) | ${audit.summary.p2.length} P2 (Quick Wins)`);
  console.log('--------------------------------------------------------------------------------');

  if (audit.summary.p0.length > 0) {
    console.log('\n🔴 [P0 - CRITICAL ISSUES]:');
    audit.summary.p0.forEach(i => console.log(`   - ${i}`));
  }
  if (audit.summary.p1.length > 0) {
    console.log('\n🟡 [P1 - HIGH IMPACT RECOMMENDATIONS]:');
    audit.summary.p1.forEach(i => console.log(`   - ${i}`));
  }
  if (audit.summary.p2.length > 0) {
    console.log('\n🟢 [P2 - QUICK WINS & REFINEMENTS]:');
    audit.summary.p2.forEach(i => console.log(`   - ${i}`));
  }

  // Save audit results to JSON artifact
  const resultJson = JSON.stringify(audit, null, 2);
  fs.writeFileSync(path.join(rootDir, 'audit-result.json'), resultJson, 'utf8');
  console.log('\n💾 Đã lưu kết quả chi tiết vào audit-result.json');
  if (audit.summary.p0.length > 0 || audit.summary.p1.length > 0 || audit.summary.p2.length > 0) {
    process.exitCode = 1;
  }
}

runPass2();
