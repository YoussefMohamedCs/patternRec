import { useState, useRef, useEffect, useCallback } from "react";

// ─── helpers ───────────────────────────────────────────────────────────────
const dist = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);

const COLORS  = ["#185FA5", "#D85A30", "#0F6E56", "#7F77DD", "#993556"];
const LIGHTER = ["#B5D4F4", "#F5C4B3", "#9FE1CB", "#CECBF6", "#F4C0D1"];

const EXAMPLE_POINTS = [
  [1, 1], [1, 3], [2, 2], [4, 4], [4, 5], [5, 4], [5, 5],
];

// ─── KMeans logic (pure functions) ─────────────────────────────────────────
function assignPoints(points, centers) {
  return points.map((p) => {
    let best = 0, bd = Infinity;
    centers.forEach((c, j) => { const d = dist(p, c); if (d < bd) { bd = d; best = j; } });
    return best;
  });
}

function recalcCenters(points, assignments, k) {
  const sums = Array.from({ length: k }, () => [0, 0]);
  const cnts = new Array(k).fill(0);
  points.forEach((p, i) => {
    sums[assignments[i]][0] += p[0];
    sums[assignments[i]][1] += p[1];
    cnts[assignments[i]]++;
  });
  return sums.map((s, j) =>
    cnts[j] ? [+(s[0] / cnts[j]).toFixed(3), +(s[1] / cnts[j]).toFixed(3)] : [0, 0]
  );
}

// ─── ScatterPlot canvas ────────────────────────────────────────────────────
function ScatterPlot({ points, centers, assignments }) {
  const canvasRef = useRef(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.offsetWidth || 300;
    const H = 280;
    canvas.width = W;
    canvas.height = H;

    const PAD = 40;
    const GW = W - PAD * 2;
    const GH = H - PAD * 2;

    const allX = points.map((p) => p[0]);
    const allY = points.map((p) => p[1]);
    const minX = Math.min(...allX, 0), maxX = Math.max(...allX, 6);
    const minY = Math.min(...allY, 0), maxY = Math.max(...allY, 6);

    const rx = (v) => PAD + ((v - minX) / (maxX - minX || 1)) * GW;
    const ry = (v) => PAD + GH - ((v - minY) / (maxY - minY || 1)) * GH;

    ctx.clearRect(0, 0, W, H);

    // grid
    ctx.strokeStyle = "rgba(0,0,0,0.07)";
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= 5; i++) {
      const x = PAD + (i * GW) / 5;
      ctx.beginPath(); ctx.moveTo(x, PAD); ctx.lineTo(x, PAD + GH); ctx.stroke();
      const y = PAD + (i * GH) / 5;
      ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(PAD + GW, y); ctx.stroke();
    }

    // axes
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(PAD, PAD); ctx.lineTo(PAD, PAD + GH); ctx.lineTo(PAD + GW, PAD + GH); ctx.stroke();

    // labels
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.font = "11px system-ui";
    for (let v = 0; v <= 6; v++) {
      if (v >= minX && v <= maxX) ctx.fillText(v, rx(v) - 3, PAD + GH + 15);
      if (v >= minY && v <= maxY) ctx.fillText(v, PAD - 18, ry(v) + 4);
    }

    // connection lines from points to their centers
    if (centers.length && assignments.some((a) => a >= 0)) {
      points.forEach((p, i) => {
        if (assignments[i] < 0) return;
        const c = centers[assignments[i]];
        ctx.beginPath();
        ctx.moveTo(rx(p[0]), ry(p[1]));
        ctx.lineTo(rx(c[0]), ry(c[1]));
        ctx.strokeStyle = LIGHTER[assignments[i] % LIGHTER.length];
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      });
    }

    // data points
    points.forEach((p, i) => {
      const cl = assignments[i] >= 0 ? assignments[i] : null;
      const color = cl !== null ? COLORS[cl % COLORS.length] : "#888780";
      ctx.beginPath();
      ctx.arc(rx(p[0]), ry(p[1]), 7, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#222";
      ctx.font = "bold 10px system-ui";
      ctx.fillText(`x${i + 1}`, rx(p[0]) + 9, ry(p[1]) - 7);
    });

    // centers (triangles)
    centers.forEach((c, j) => {
      const cx = rx(c[0]), cy = ry(c[1]);
      const s = 10;
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s, cy + s);
      ctx.lineTo(cx - s, cy + s);
      ctx.closePath();
      ctx.fillStyle = COLORS[j % COLORS.length];
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#111";
      ctx.font = "bold 11px system-ui";
      ctx.fillText(`C${j + 1}`, cx + 11, cy - 9);
    });
  }, [points, centers, assignments]);

  useEffect(() => {
    draw();
    const obs = new ResizeObserver(draw);
    if (canvasRef.current) obs.observe(canvasRef.current);
    return () => obs.disconnect();
  }, [draw]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: "100%", height: 280, borderRadius: 8, border: "0.5px solid #e0ddd8", display: "block" }}
    />
  );
}

// ─── DistanceTable ─────────────────────────────────────────────────────────
function DistanceTable({ points, centers, assignments }) {
  if (!centers.length) return <p style={styles.muted}>Run Initialize first.</p>;
  const k = centers.length;

  return (
    <div style={{ overflowX: "auto" }}>
      <table style={styles.table}>
        <thead>
          <tr>
            <th style={styles.th}>Point</th>
            {centers.map((_, j) => (
              <th key={j} style={{ ...styles.th, color: COLORS[j] }}>d(C{j + 1})</th>
            ))}
            <th style={styles.th}>Cluster</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p, i) => {
            const dists = centers.map((c) => dist(p, c).toFixed(3));
            const cl = assignments[i] >= 0 ? assignments[i] : 0;
            return (
              <tr key={i}>
                <td style={styles.td}>
                  x{i + 1}=({p[0]},{p[1]})
                </td>
                {dists.map((d, j) => (
                  <td
                    key={j}
                    style={{
                      ...styles.td,
                      fontWeight: assignments[i] === j ? 600 : 400,
                      color: assignments[i] === j ? COLORS[j] : "#555",
                    }}
                  >
                    {d}
                  </td>
                ))}
                <td style={styles.td}>
                  <span
                    style={{
                      display: "inline-block",
                      width: 10, height: 10,
                      borderRadius: "50%",
                      background: COLORS[cl < k ? cl : 0],
                      marginRight: 5,
                      verticalAlign: "middle",
                    }}
                  />
                  C{(assignments[i] >= 0 ? assignments[i] : 0) + 1}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ─── Main App ──────────────────────────────────────────────────────────────
export default function KMeansApp() {
  const [points, setPoints]         = useState(EXAMPLE_POINTS);
  const [k, setK]                   = useState(2);
  const [centers, setCenters]       = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [step, setStep]             = useState(0);
  const [converged, setConverged]   = useState(false);
  const [log, setLog]               = useState([]);
  const [newPx, setNewPx]           = useState(3);
  const [newPy, setNewPy]           = useState(3);
  const autoRef = useRef(null);

  const addLog = (msg) => setLog((prev) => [...prev, msg]);

  const handleReset = useCallback(() => {
    setCenters([]); setAssignments([]); setStep(0);
    setConverged(false); setLog([]);
    clearInterval(autoRef.current);
  }, []);

  const handleLoadExample = () => {
    setPoints(EXAMPLE_POINTS); setK(2); handleReset();
  };

  const handleAddPoint = () => {
    setPoints((prev) => [...prev, [parseFloat(newPx), parseFloat(newPy)]]);
    handleReset();
  };

  const handleRemovePoint = (i) => {
    setPoints((prev) => prev.filter((_, idx) => idx !== i));
    handleReset();
  };

  const handleInit = () => {
    if (points.length < k) { alert(`Need at least ${k} points`); return; }
    const initCenters = points.slice(0, k).map((p) => [...p]);
    setCenters(initCenters);
    setAssignments(new Array(points.length).fill(-1));
    setStep(0); setConverged(false); setLog([]);
    addLog(`Initialized ${k} centers: ${initCenters.map((c, j) => `C${j + 1}=(${c[0]},${c[1]})`).join("  |  ")}`);
  };

  const doStep = useCallback(
    (currentCenters, currentAssignments, currentStep) => {
      const newAssign = assignPoints(points, currentCenters);
      const changed = newAssign.some((a, i) => a !== currentAssignments[i]);
      const ns = currentStep + 1;

      setAssignments(newAssign);
      setStep(ns);

      const assignLog = points.map((p, i) => `x${i + 1}→C${newAssign[i] + 1}`).join("  ");
      addLog(`Step ${ns} — Assign: ${assignLog}`);

      if (!changed) {
        setConverged(true);
        addLog(`✓ Converged after ${ns} step${ns > 1 ? "s" : ""}!`);
        clearInterval(autoRef.current);
        return { done: true, centers: currentCenters, assignments: newAssign };
      }

      const newCenters = recalcCenters(points, newAssign, currentCenters.length);
      setCenters(newCenters);
      addLog(`Step ${ns} — New centers: ${newCenters.map((c, j) => `C${j + 1}=(${c[0]},${c[1]})`).join("  |  ")}`);
      return { done: false, centers: newCenters, assignments: newAssign };
    },
    [points]
  );

  // We store mutable refs so interval can access latest state
  const stateRef = useRef({ centers, assignments, step, converged });
  useEffect(() => { stateRef.current = { centers, assignments, step, converged }; }, [centers, assignments, step, converged]);

  const handleStep = () => {
    const { centers: c, assignments: a, step: s, converged: cv } = stateRef.current;
    if (cv || !c.length) return;
    doStep(c, a, s);
  };

  const handleAutoRun = () => {
    clearInterval(autoRef.current);
    autoRef.current = setInterval(() => {
      const { centers: c, assignments: a, step: s, converged: cv } = stateRef.current;
      if (cv || s > 50) { clearInterval(autoRef.current); return; }
      const result = doStep(c, a, s);
      if (result.done) clearInterval(autoRef.current);
    }, 700);
  };

  const ready = centers.length > 0 && !converged;
  const logRef = useRef(null);
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [log]);

  return (
    <div style={styles.app}>
      {/* Header */}
      <div style={styles.header}>
        <h1 style={styles.h1}>K-Means Clustering</h1>
        <p style={styles.subtitle}>Pattern Recognition — Interactive Step-by-Step Solver</p>
      </div>

      {/* Data panel */}
      <div style={styles.card}>
        <p style={styles.cardTitle}>Data Points</p>
        <div style={styles.chipRow}>
          {points.map((p, i) => (
            <button key={i} style={styles.chip} onClick={() => handleRemovePoint(i)} title="Click to remove">
              x{i + 1}=({p[0]},{p[1]}) ×
            </button>
          ))}
        </div>
        <div style={styles.inputRow}>
          <label style={styles.label}>x:</label>
          <input style={styles.numInput} type="number" value={newPx} min={0} max={20} step={0.5}
            onChange={(e) => setNewPx(e.target.value)} />
          <label style={styles.label}>y:</label>
          <input style={styles.numInput} type="number" value={newPy} min={0} max={20} step={0.5}
            onChange={(e) => setNewPy(e.target.value)} />
          <button style={styles.btn} onClick={handleAddPoint}>+ Add point</button>
          <button style={styles.btn} onClick={handleLoadExample}>Load lecture example (x1–x7)</button>
          <label style={{ ...styles.label, marginLeft: 12 }}>K =</label>
          <input style={{ ...styles.numInput, width: 40 }} type="number" value={k} min={2} max={5}
            onChange={(e) => { setK(parseInt(e.target.value) || 2); handleReset(); }} />
        </div>
      </div>

      {/* Controls */}
      <div style={styles.controls}>
        <button style={{ ...styles.btn, ...styles.btnPrimary }} onClick={handleInit}>
          Initialize
        </button>
        <button style={{ ...styles.btn, ...(ready ? {} : styles.btnDisabled) }} onClick={handleStep} disabled={!ready}>
          Next step ▶
        </button>
        <button style={{ ...styles.btn, ...(ready ? {} : styles.btnDisabled) }} onClick={handleAutoRun} disabled={!ready}>
          Auto-run ⚡
        </button>
        <button style={styles.btn} onClick={handleReset}>Reset</button>
        <span style={styles.badge}>Step {step}</span>
        {converged && (
          <span style={styles.convergedBadge}>✓ Converged after {step} steps!</span>
        )}
      </div>

      {/* Main panels */}
      <div style={styles.panels}>
        <div style={styles.card}>
          <p style={styles.cardTitle}>Scatter Plot</p>
          <ScatterPlot points={points} centers={centers} assignments={assignments} />
          <div style={styles.legend}>
            {centers.map((c, j) => (
              <span key={j} style={styles.legendItem}>
                <span style={{ ...styles.legendDot, background: COLORS[j] }} />
                C{j + 1} = ({c[0]}, {c[1]})
              </span>
            ))}
            <span style={styles.legendItem}>
              <span style={{ ...styles.legendDot, background: "#555", borderRadius: 2 }} />
              ▲ = center
            </span>
          </div>
        </div>

        <div style={styles.card}>
          <p style={styles.cardTitle}>Distance Table</p>
          <DistanceTable points={points} centers={centers} assignments={assignments} />
        </div>
      </div>

      {/* Log */}
      <div style={styles.card}>
        <p style={styles.cardTitle}>Iteration Log</p>
        <div ref={logRef} style={styles.logBox}>
          {log.length === 0 && <span style={styles.muted}>Log is empty — press Initialize to begin.</span>}
          {log.map((l, i) => (
            <div key={i} style={styles.logLine}>{l}</div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────
const styles = {
  app: { fontFamily: "'Segoe UI', system-ui, sans-serif", maxWidth: 900, margin: "0 auto", padding: "24px 16px", color: "#1a1a1a", background: "#f8f7f4", minHeight: "100vh" },
  header: { marginBottom: 20 },
  h1: { fontSize: 22, fontWeight: 600, margin: 0, color: "#111" },
  subtitle: { fontSize: 13, color: "#666", marginTop: 4 },
  card: { background: "#fff", borderRadius: 12, border: "0.5px solid #e0ddd8", padding: "16px 20px", marginBottom: 12 },
  cardTitle: { fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "#888", marginBottom: 12 },
  chipRow: { display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 },
  chip: { fontSize: 12, padding: "3px 10px", borderRadius: 99, border: "0.5px solid #ddd", background: "#f4f3ef", cursor: "pointer", color: "#333" },
  inputRow: { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" },
  label: { fontSize: 13, color: "#666" },
  numInput: { width: 52, fontSize: 13, padding: "4px 8px", borderRadius: 8, border: "0.5px solid #ccc", textAlign: "center" },
  controls: { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 12 },
  btn: { padding: "7px 16px", fontSize: 13, borderRadius: 8, cursor: "pointer", border: "0.5px solid #ccc", background: "#fff", color: "#333", fontFamily: "inherit" },
  btnPrimary: { background: "#185FA5", color: "#fff", borderColor: "#185FA5" },
  btnDisabled: { opacity: 0.4, cursor: "not-allowed" },
  badge: { fontSize: 12, padding: "3px 12px", borderRadius: 99, background: "#f0eee8", color: "#666", fontWeight: 500 },
  convergedBadge: { fontSize: 13, fontWeight: 600, color: "#0F6E56", background: "#E1F5EE", padding: "5px 14px", borderRadius: 8 },
  panels: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 },
  legend: { display: "flex", flexWrap: "wrap", gap: 12, marginTop: 10 },
  legendItem: { display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "#555" },
  legendDot: { display: "inline-block", width: 10, height: 10, borderRadius: "50%" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th: { textAlign: "left", padding: "6px 8px", borderBottom: "0.5px solid #eee", fontWeight: 600, fontSize: 12, color: "#666" },
  td: { padding: "5px 8px", borderBottom: "0.5px solid #f0eee8", fontSize: 13, color: "#333" },
  logBox: { fontSize: 12, color: "#555", background: "#f8f7f4", borderRadius: 8, padding: 12, maxHeight: 130, overflowY: "auto", lineHeight: 1.9 },
  logLine: { padding: "1px 0" },
  muted: { color: "#aaa", fontSize: 13 },
};