/* ============================================================================
 * Interactive Knowledge Graph Renderer (HTML5 High-DPI Canvas)
 * - Pan (mouse & touch drag), Zoom (buttons, wheel, pinch)
 * - Category color coding across all 9 categories
 * - Click/Tap node to inspect literary details & highlight connected edges
 * ============================================================================ */

const KnowledgeGraph = {
    canvas: null,
    ctx: null,
    nodes: [],
    edges: [],
    nodeMap: {},
    selectedWord: 'วัสสการพราหมณ์',
    filterCategory: 'ALL',
    focusNeighborsOnly: false,
    camX: 0,
    camY: 0,
    zoom: 0.92,
    isDragging: false,
    dragMoved: false,
    dragStartX: 0,
    dragStartY: 0,
    camStartX: 0,
    camStartY: 0,
    pinchStartDist: 0,
    pinchStartZoom: 1,
    onSelectCallback: null,
    initialized: false,

    init(canvasId, onSelect) {
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) return;
        this.ctx = this.canvas.getContext('2d');
        this.onSelectCallback = onSelect;

        if (!this.initialized) {
            this.buildLayout();
            this.bindEvents();
            this.initialized = true;
        }
        this.resize();
        this.centerOnWord(this.selectedWord, false);
        this.render();
    },

    buildLayout() {
        const catNames = Object.keys(LITERARY_CATEGORIES);
        const catCount = catNames.length;
        const grouped = {};
        catNames.forEach(c => { grouped[c] = []; });

        ALL_WORDS.forEach(word => {
            const cat = WORD_DATA[word].category;
            if (grouped[cat]) grouped[cat].push(word);
        });

        this.nodes = [];
        this.nodeMap = {};

        // Cluster nodes by category sector, then run gentle force relaxation
        catNames.forEach((cat, cIdx) => {
            const words = grouped[cat];
            const sectorAngle = (Math.PI * 2 * cIdx) / catCount - Math.PI / 2;
            const clusterDist = 260;
            const cx = Math.cos(sectorAngle) * clusterDist;
            const cy = Math.sin(sectorAngle) * clusterDist;

            words.forEach((word, wIdx) => {
                const subAngle = sectorAngle + ((wIdx - (words.length - 1) / 2) * 0.48);
                const subRadius = 70 + (wIdx % 3) * 68;
                const node = {
                    word,
                    category: cat,
                    color: LITERARY_CATEGORIES[cat].color,
                    degree: WORD_GRAPH[word].size,
                    x: cx + Math.cos(subAngle) * subRadius,
                    y: cy + Math.sin(subAngle) * subRadius,
                    vx: 0,
                    vy: 0
                };
                this.nodes.push(node);
                this.nodeMap[word] = node;
            });
        });

        // Build unique edge list
        const seen = new Set();
        this.edges = [];
        ALL_WORDS.forEach(a => {
            WORD_GRAPH[a].forEach(b => {
                const key = getPairKey(a, b);
                if (!seen.has(key)) {
                    seen.add(key);
                    this.edges.push({ a, b });
                }
            });
        });

        // Run deterministic spring-repulsion simulation so labels don't overlap
        for (let iter = 0; iter < 140; iter++) {
            for (let i = 0; i < this.nodes.length; i++) {
                for (let j = i + 1; j < this.nodes.length; j++) {
                    const n1 = this.nodes[i];
                    const n2 = this.nodes[j];
                    const dx = n2.x - n1.x;
                    const dy = n2.y - n1.y;
                    const distSq = dx * dx + dy * dy + 1;
                    const dist = Math.sqrt(distSq);
                    const minSep = 118;
                    if (dist < minSep * 1.8) {
                        const force = (3400 / distSq);
                        const fx = (dx / dist) * force;
                        const fy = (dy / dist) * force;
                        n1.vx -= fx;
                        n1.vy -= fy;
                        n2.vx += fx;
                        n2.vy += fy;
                    }
                }
            }

            // Attract connected nodes gently
            for (const e of this.edges) {
                const n1 = this.nodeMap[e.a];
                const n2 = this.nodeMap[e.b];
                const dx = n2.x - n1.x;
                const dy = n2.y - n1.y;
                const dist = Math.sqrt(dx * dx + dy * dy) || 1;
                const targetDist = 145;
                const pull = (dist - targetDist) * 0.014;
                const fx = (dx / dist) * pull;
                const fy = (dy / dist) * pull;
                n1.vx += fx;
                n1.vy += fy;
                n2.vx -= fx;
                n2.vy -= fy;
            }

            // Keep centered
            for (const n of this.nodes) {
                n.vx -= n.x * 0.003;
                n.vy -= n.y * 0.003;
                n.x += n.vx * 0.65;
                n.y += n.vy * 0.65;
                n.vx *= 0.72;
                n.vy *= 0.72;
            }
        }
    },

    resize() {
        if (!this.canvas || !this.canvas.parentElement) return;
        const rect = this.canvas.parentElement.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(280, rect.width);
        const h = Math.max(320, rect.height);
        this.canvas.width = w * dpr;
        this.canvas.height = h * dpr;
        this.canvas.style.width = `${w}px`;
        this.canvas.style.height = `${h}px`;
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.viewWidth = w;
        this.viewHeight = h;
        this.render();
    },

    setFilterCategory(cat) {
        this.filterCategory = cat;
        this.render();
    },

    setFocusNeighborsOnly(enabled) {
        this.focusNeighborsOnly = enabled;
        this.render();
    },

    selectWord(word, center = true) {
        if (!this.nodeMap[word]) return;
        this.selectedWord = word;
        if (center) this.centerOnWord(word, true);
        else this.render();
        if (this.onSelectCallback) this.onSelectCallback(word);
    },

    centerOnWord(word, renderNow = true) {
        const node = this.nodeMap[word];
        if (!node) return;
        this.camX = -node.x;
        this.camY = -node.y;
        if (renderNow) this.render();
    },

    zoomBy(factor) {
        this.zoom = Math.max(0.38, Math.min(2.2, this.zoom * factor));
        this.render();
    },

    resetView() {
        this.zoom = this.viewWidth < 500 ? 0.62 : 0.85;
        this.camX = 0;
        this.camY = 0;
        this.render();
    },

    screenToWorld(sx, sy) {
        const wx = (sx - this.viewWidth / 2) / this.zoom - this.camX;
        const wy = (sy - this.viewHeight / 2) / this.zoom - this.camY;
        return { x: wx, y: wy };
    },

    findNodeAt(sx, sy) {
        const pt = this.screenToWorld(sx, sy);
        for (let i = this.nodes.length - 1; i >= 0; i--) {
            const n = this.nodes[i];
            if (!this.isNodeVisible(n)) continue;
            const r = this.getNodeRadius(n) + 8;
            const dx = pt.x - n.x;
            const dy = pt.y - n.y;
            if (dx * dx + dy * dy <= r * r) return n;
        }
        return null;
    },

    isNodeVisible(n) {
        if (this.focusNeighborsOnly && this.selectedWord) {
            if (n.word !== this.selectedWord && !WORD_GRAPH[this.selectedWord].has(n.word)) {
                return false;
            }
        }
        if (this.filterCategory !== 'ALL' && n.category !== this.filterCategory) {
            // Keep selected word and direct neighbors lightly visible? Hide non-matching unless connected to selected
            return n.word === this.selectedWord;
        }
        return true;
    },

    getNodeRadius(n) {
        if (n.word === this.selectedWord) return 24;
        return Math.min(21, 13 + n.degree * 1.1);
    },

    render() {
        if (!this.ctx || !this.viewWidth) return;
        const ctx = this.ctx;
        const w = this.viewWidth;
        const h = this.viewHeight;

        ctx.clearRect(0, 0, w, h);

        // Subtle radial background inside graph viewport
        const bgGrad = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, Math.max(w, h) * 0.7);
        bgGrad.addColorStop(0, 'rgba(49, 16, 104, 0.35)');
        bgGrad.addColorStop(1, 'rgba(11, 6, 20, 0.92)');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.scale(this.zoom, this.zoom);
        ctx.translate(this.camX, this.camY);

        const activeSet = WORD_GRAPH[this.selectedWord] || new Set();

        // Draw edges
        for (const e of this.edges) {
            const n1 = this.nodeMap[e.a];
            const n2 = this.nodeMap[e.b];
            if (!this.isNodeVisible(n1) || !this.isNodeVisible(n2)) continue;

            const isConnectedToSelected = e.a === this.selectedWord || e.b === this.selectedWord;
            ctx.beginPath();
            ctx.moveTo(n1.x, n1.y);
            ctx.lineTo(n2.x, n2.y);
            if (isConnectedToSelected) {
                ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
                ctx.lineWidth = 2.6;
            } else {
                ctx.strokeStyle = 'rgba(167, 139, 250, 0.18)';
                ctx.lineWidth = 1.1;
            }
            ctx.stroke();
        }

        // Draw nodes
        for (const n of this.nodes) {
            if (!this.isNodeVisible(n)) continue;
            const isSelected = n.word === this.selectedWord;
            const isNeighbor = activeSet.has(n.word);
            const r = this.getNodeRadius(n);

            // Outer glow for selected & neighbors
            if (isSelected || isNeighbor) {
                ctx.beginPath();
                ctx.arc(n.x, n.y, r + (isSelected ? 8 : 4), 0, Math.PI * 2);
                ctx.fillStyle = isSelected ? 'rgba(253, 224, 71, 0.25)' : 'rgba(167, 139, 250, 0.16)';
                ctx.fill();
            }

            // Node circle
            ctx.beginPath();
            ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
            ctx.fillStyle = isSelected ? '#F59E0B' : n.color;
            ctx.globalAlpha = (!isSelected && !isNeighbor && !this.focusNeighborsOnly) ? 0.78 : 1;
            ctx.fill();
            ctx.globalAlpha = 1;

            ctx.lineWidth = isSelected ? 3 : (isNeighbor ? 2 : 1.2);
            ctx.strokeStyle = isSelected ? '#FEF08A' : (isNeighbor ? '#FDE047' : 'rgba(255,255,255,0.45)');
            ctx.stroke();

            // Label pill
            const fontSize = isSelected ? 14 : (isNeighbor ? 12.5 : 11.5);
            ctx.font = `${isSelected ? '700' : '600'} ${fontSize}px Prompt, Kanit, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';

            const labelY = n.y + r + 5;
            const textMetrics = ctx.measureText(n.word);
            const padX = 6;
            const boxW = textMetrics.width + padX * 2;
            const boxH = fontSize + 6;

            ctx.fillStyle = isSelected ? 'rgba(22, 10, 43, 0.94)' : 'rgba(11, 6, 20, 0.78)';
            this._roundRect(ctx, n.x - boxW / 2, labelY - 2, boxW, boxH, 6);
            ctx.fill();

            if (isSelected) {
                ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
                ctx.lineWidth = 1;
                ctx.stroke();
            }

            ctx.fillStyle = isSelected ? '#FEF08A' : (isNeighbor ? '#FFFFFF' : '#DDD6FE');
            ctx.fillText(n.word, n.x, labelY);
        }

        ctx.restore();
    },

    _roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    },

    bindEvents() {
        const c = this.canvas;
        window.addEventListener('resize', () => {
            if (c.offsetParent !== null) this.resize();
        });

        // Mouse events
        c.addEventListener('mousedown', (e) => {
            const rect = c.getBoundingClientRect();
            this.isDragging = true;
            this.dragMoved = false;
            this.dragStartX = e.clientX - rect.left;
            this.dragStartY = e.clientY - rect.top;
            this.camStartX = this.camX;
            this.camStartY = this.camY;
        });

        window.addEventListener('mousemove', (e) => {
            if (!this.isDragging) return;
            const rect = c.getBoundingClientRect();
            const sx = e.clientX - rect.left;
            const sy = e.clientY - rect.top;
            const dx = sx - this.dragStartX;
            const dy = sy - this.dragStartY;
            if (Math.abs(dx) > 4 || Math.abs(dy) > 4) this.dragMoved = true;
            this.camX = this.camStartX + dx / this.zoom;
            this.camY = this.camStartY + dy / this.zoom;
            this.render();
        });

        window.addEventListener('mouseup', (e) => {
            if (!this.isDragging) return;
            this.isDragging = false;
            if (!this.dragMoved) {
                const rect = c.getBoundingClientRect();
                const hit = this.findNodeAt(e.clientX - rect.left, e.clientY - rect.top);
                if (hit) {
                    AudioEngine.playSFX('click');
                    this.selectWord(hit.word, false);
                }
            }
        });

        c.addEventListener('wheel', (e) => {
            e.preventDefault();
            const factor = e.deltaY < 0 ? 1.12 : 0.89;
            this.zoomBy(factor);
        }, { passive: false });

        // Touch events (1-finger pan/tap, 2-finger pinch zoom)
        c.addEventListener('touchstart', (e) => {
            const rect = c.getBoundingClientRect();
            if (e.touches.length === 1) {
                this.isDragging = true;
                this.dragMoved = false;
                this.dragStartX = e.touches[0].clientX - rect.left;
                this.dragStartY = e.touches[0].clientY - rect.top;
                this.camStartX = this.camX;
                this.camStartY = this.camY;
            } else if (e.touches.length === 2) {
                this.isDragging = false;
                this.pinchStartDist = Math.hypot(
                    e.touches[0].clientX - e.touches[1].clientX,
                    e.touches[0].clientY - e.touches[1].clientY
                );
                this.pinchStartZoom = this.zoom;
            }
        }, { passive: true });

        c.addEventListener('touchmove', (e) => {
            const rect = c.getBoundingClientRect();
            if (e.touches.length === 1 && this.isDragging) {
                e.preventDefault();
                const sx = e.touches[0].clientX - rect.left;
                const sy = e.touches[0].clientY - rect.top;
                const dx = sx - this.dragStartX;
                const dy = sy - this.dragStartY;
                if (Math.abs(dx) > 6 || Math.abs(dy) > 6) this.dragMoved = true;
                this.camX = this.camStartX + dx / this.zoom;
                this.camY = this.camStartY + dy / this.zoom;
                this.render();
            } else if (e.touches.length === 2 && this.pinchStartDist > 0) {
                e.preventDefault();
                const dist = Math.hypot(
                    e.touches[0].clientX - e.touches[1].clientX,
                    e.touches[0].clientY - e.touches[1].clientY
                );
                this.zoom = Math.max(0.38, Math.min(2.2, this.pinchStartZoom * (dist / this.pinchStartDist)));
                this.render();
            }
        }, { passive: false });

        c.addEventListener('touchend', (e) => {
            if (e.touches.length === 0 && this.isDragging) {
                this.isDragging = false;
                if (!this.dragMoved) {
                    const rect = c.getBoundingClientRect();
                    const touch = e.changedTouches[0];
                    const hit = this.findNodeAt(touch.clientX - rect.left, touch.clientY - rect.top);
                    if (hit) {
                        AudioEngine.playSFX('click');
                        this.selectWord(hit.word, false);
                    }
                }
            }
        });
    }
};
