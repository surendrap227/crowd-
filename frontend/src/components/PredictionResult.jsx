import { memo, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  Car,
  CloudSun,
  Clock3,
  Flag,
  LineChart as LineChartIcon,
  LoaderCircle,
  MapPin,
  RefreshCw,
  TrendingUp,
  Waves
} from "lucide-react";

function buildMetricNotes(result, form, toNumberOrZero) {
  return {
    crowdScore: [
      "Crowd Score is calculated by adding four values.",
      "Traffic + Weather + Events + Time Weight.",
      `Current calculation: ${toNumberOrZero(result.breakdown.traffic)} + ${toNumberOrZero(result.breakdown.weather)} + ${toNumberOrZero(result.breakdown.events)} + ${toNumberOrZero(result.breakdown.timeWeight)} = ${toNumberOrZero(result.breakdown.traffic) + toNumberOrZero(result.breakdown.weather) + toNumberOrZero(result.breakdown.events) + toNumberOrZero(result.breakdown.timeWeight)}.`,
      `Current predicted Crowd Score = ${result.crowdScore}`
    ],
    level: [
      "Level is assigned from the final Crowd Score range.",
      "Higher score means higher crowd level.",
      `Current level: ${result.level}`
    ],
    selectedLocation: [
      "Selected Location comes from the famous place you picked before prediction.",
      "All factors are calculated for this location.",
      `Current location: ${result.location?.placeName || form.placeName}`
    ],
    traffic: [
      "Traffic score is calculated using road congestion level, number of vehicles, and peak hour impact.",
      "Higher congestion increases the score.",
      `Current value: ${result.breakdown.traffic}`
    ],
    weather: [
      "Weather score is calculated based on rain probability, temperature comfort level, and severe weather alerts.",
      "Unfavorable weather slightly affects crowd movement.",
      `Current value: ${result.breakdown.weather}`
    ],
    events: [
      "Events score is calculated using number of nearby events multiplied by impact weight.",
      "More events increase crowd density.",
      "No events today = 0.",
      `Current value: ${result.breakdown.events}`
    ],
    timeWeight: [
      "Time weight is calculated based on time of day.",
      "Peak hours have higher value, normal hours have medium value, and late night has lower value.",
      `Current value: ${result.breakdown.timeWeight}`
    ]
  };
}

const ResultCard = memo(function ResultCard({ card, active, focused = false, onClick, showRefresh, onRefresh, refreshing }) {
  return (
    <div
      role="button"
      tabIndex={0}
      className={`prediction-metric-card ${active ? "active" : ""} ${focused ? "focused" : ""}`}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      }}
      aria-pressed={active}
      aria-label={`Open ${card.label} details`}
    >
      <div className="prediction-metric-head">
        <span className="prediction-metric-icon" aria-hidden="true">{card.icon}</span>
        <h4>{card.label}</h4>
      </div>
      <div className="prediction-metric-body">
        <p className="prediction-metric-caption">{card.caption}</p>
        <p className={`prediction-metric-value ${card.valueClassName || ""}`.trim()}>{card.value}</p>
      </div>
      {showRefresh && (
        <div className="prediction-metric-actions">
          <button
            type="button"
            className="prediction-refresh-btn"
            onClick={(event) => {
              event.stopPropagation();
              onRefresh();
            }}
            disabled={refreshing}
            aria-busy={refreshing}
          >
            {refreshing ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <RefreshCw size={16} aria-hidden="true" />}
            {refreshing ? "Refreshing..." : "Refresh Score"}
          </button>
        </div>
      )}
    </div>
  );
});

function PredictionResult({
  result,
  form,
  expandedMetric,
  onToggleMetric,
  insightsUpdatedAt,
  renderInsightsForMetric,
  toNumberOrZero,
  onRefreshScore
}) {
  const safeResult = result || {
    crowdScore: 0,
    level: "-",
    location: {},
    breakdown: { traffic: 0, weather: 0, events: 0, timeWeight: 0 }
  };
  const safeForm = form || { placeName: "" };
  const [displayScore, setDisplayScore] = useState(toNumberOrZero(result?.crowdScore));
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const [focusedCardKey, setFocusedCardKey] = useState("");
  const [activeCardKey, setActiveCardKey] = useState("");
  const currentScore = toNumberOrZero(safeResult.crowdScore);

  useEffect(() => {
    const from = displayScore;
    const to = currentScore;
    if (from === to) return undefined;

    let animationFrameId;
    const startedAt = performance.now();
    const duration = 520;

    const animate = (now) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - ((1 - progress) ** 3);
      const nextValue = Math.round(from + ((to - from) * eased));
      setDisplayScore(nextValue);
      if (progress < 1) animationFrameId = requestAnimationFrame(animate);
    };

    animationFrameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrameId);
  }, [currentScore]);

  const notes = buildMetricNotes(safeResult, safeForm, toNumberOrZero);

  const cards = useMemo(() => ([
    {
      key: "crowdScore",
      label: "Crowd Score",
      icon: <LineChartIcon size={18} />,
      caption: "Current Score",
      value: displayScore,
      valueClassName: "metric-value-large"
    },
    {
      key: "level",
      label: "Level",
      icon: <TrendingUp size={18} />,
      caption: "Current Level",
      value: safeResult.level,
      valueClassName: `level-pill level-${String(safeResult.level || "").toLowerCase()}`
    },
    {
      key: "selectedLocation",
      label: "Selected Location",
      icon: <MapPin size={18} />,
      caption: "Target Area",
      value: safeResult.location?.placeName || safeForm.placeName,
      valueClassName: "metric-value-location"
    },
    {
      key: "traffic",
      label: "Traffic",
      icon: <Car size={18} />,
      caption: "Current Value",
      value: safeResult.breakdown.traffic,
      valueClassName: "metric-value-number"
    },
    {
      key: "weather",
      label: "Weather",
      icon: <CloudSun size={18} />,
      caption: "Current Value",
      value: safeResult.breakdown.weather,
      valueClassName: "metric-value-number"
    },
    {
      key: "events",
      label: "Events",
      icon: <Flag size={18} />,
      caption: "Current Value",
      value: safeResult.breakdown.events,
      valueClassName: "metric-value-number"
    },
    {
      key: "timeWeight",
      label: "Time Weight",
      icon: <Clock3 size={18} />,
      caption: "Current Value",
      value: safeResult.breakdown.timeWeight,
      valueClassName: "metric-value-number"
    }
  ]), [safeResult, safeForm.placeName, displayScore]);

  const selectedKey = focusedCardKey || activeCardKey;
  const activeCard = cards.find((item) => item.key === selectedKey) || null;

  useEffect(() => {
    if (expandedMetric) {
      setActiveCardKey(expandedMetric);
    }
  }, [expandedMetric]);

  if (!result) return null;

  async function handleRefresh() {
    if (!onRefreshScore || refreshing) return;
    setRefreshError("");
    setRefreshing(true);
    try {
      await onRefreshScore();
    } catch (err) {
      setRefreshError(err?.message || "Unable to refresh score right now.");
    } finally {
      setRefreshing(false);
    }
  }

  function handleCardSelect(key) {
    onToggleMetric(key);
    setActiveCardKey(key);
    setFocusedCardKey(key);
  }

  return (
    <div className="result-card premium-result-card cp-lms-result">
      <h3>Prediction Result</h3>

      {focusedCardKey ? (
        <div className="prediction-focus-view">
          <button
            type="button"
            className="prediction-back-btn"
            onClick={() => {
              setFocusedCardKey("");
              setActiveCardKey("");
              onToggleMetric("");
            }}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back to all results
          </button>
          <ResultCard
            card={activeCard}
            active
            focused
            onClick={() => handleCardSelect(activeCard.key)}
            showRefresh={activeCard.key === "crowdScore"}
            onRefresh={handleRefresh}
            refreshing={refreshing}
          />
        </div>
      ) : (
        <div className="prediction-cards-scroll">
          <div className="prediction-card-grid">
            {cards.map((card) => (
              <ResultCard
                key={card.key}
                card={card}
                active={selectedKey === card.key}
                onClick={() => handleCardSelect(card.key)}
                showRefresh={card.key === "crowdScore"}
                onRefresh={handleRefresh}
                refreshing={refreshing}
              />
            ))}
          </div>
        </div>
      )}

      {activeCard && (
        <div className="prediction-detail-panel" role="region" aria-live="polite" aria-label={`${activeCard.label} details`}>
          <div className="result-note-box prediction-note-box">
            <h4>{activeCard.label} Details</h4>
            {(notes[activeCard.key] || []).map((line) => (
              <p key={`${activeCard.key}-${line}`}>{line}</p>
            ))}
            <div className="crowd-insights-panel">
              <div className="insights-refresh-meta">
                <Waves size={14} />
                <span>{insightsUpdatedAt ? `Updated ${insightsUpdatedAt.toLocaleTimeString()}` : "Waiting for data"}</span>
              </div>
              {renderInsightsForMetric(activeCard.key)}
            </div>
          </div>
          {refreshError && <p className="crowd-score-error" role="status">{refreshError}</p>}
        </div>
      )}
    </div>
  );
}

export default memo(PredictionResult);
