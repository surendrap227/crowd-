﻿import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Car,
  CloudSun,
  Clock3,
  Flag,
  LayoutDashboard,
  Lightbulb,
  LoaderCircle,
  MapPin,
  Moon,
  Waves,
  Sun,
  TrendingUp
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import AuthPage from "./auth/AuthPage";
import AdminPage from "./auth/AdminPage";
import PredictionResult from "./components/PredictionResult";

const SESSION_KEY = "pct_session";
const APP_THEME_KEY = "pct_app_theme";

async function predictCrowd(payload) {
  const res = await fetch("/api/crowd/predict", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || data.message || "Prediction failed");
  }

  return data;
}

async function fetchLocationOptions(level, query, filters = {}) {
  const params = new URLSearchParams({
    level,
    q: query || "",
    state: filters.state || "",
    district: filters.district || "",
    town: filters.town || "",
    village: ""
  });

  const res = await fetch(`/api/crowd/location-options?${params.toString()}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to load options");
  }
  return Array.isArray(data.options) ? data.options : [];
}

async function fetchNearbyFamousLocations(query) {
  const res = await fetch(`/api/crowd/locations?q=${encodeURIComponent(query)}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || data.message || "Failed to load famous locations");
  }
  return Array.isArray(data.locations) ? data.locations : [];
}

async function fetchCrowdInsights(payload) {
  const res = await fetch("/api/crowd/insights", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || data.message || "Failed to fetch crowd insights");
  }
  return data;
}

function uniqueByCaseInsensitive(values) {
  const seen = new Set();
  const output = [];
  for (const value of values) {
    const key = String(value || "").trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    output.push(value);
  }
  return output;
}

function buildAreaQuery(form) {
  return [form.town, form.district, form.state]
    .map((v) => String(v || "").trim())
    .filter(Boolean)
    .join(", ");
}

function getPeriodForHour(hour) {
  if (hour >= 0 && hour <= 7) return "night";
  if (hour >= 8 && hour <= 15) return "day";
  return "evening";
}

function getImpactLabel(value) {
  if (value >= 34) return "High impact";
  if (value >= 22) return "Medium impact";
  return "Low impact";
}

function Selector({
  label,
  value,
  placeholder,
  loading,
  options,
  selectedValue,
  onChange,
  onSelect,
  disabled
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="selector-block">
      <label>{label}</label>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setTimeout(() => setIsOpen(false), 120)}
        disabled={disabled}
      />
      {isOpen && loading && <div className="selector-hint">Loading...</div>}
      {isOpen && !loading && options.length > 0 && (
        <div className="selector-options">
          {options.map((item) => (
            <button
              type="button"
              key={item}
              className={`selector-option ${selectedValue.toLowerCase() === item.toLowerCase() ? "selected" : ""}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onSelect(item);
                setIsOpen(false);
              }}
            >
              {item}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState("auth");
  const [appTheme, setAppTheme] = useState(() => localStorage.getItem(APP_THEME_KEY) === "dark" ? "dark" : "light");
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    } catch {
      return null;
    }
  });

  const [form, setForm] = useState(() => {
    const now = new Date();
    return {
      state: "",
      district: "",
      town: "",
      placeName: "",
      date: now.toISOString().slice(0, 10),
      time: "10:00"
    };
  });

  const [selectedLocation, setSelectedLocation] = useState(null);
  const [result, setResult] = useState(null);
  const [expandedMetric, setExpandedMetric] = useState("");
  const [activeSidebarItem, setActiveSidebarItem] = useState("overview");
  const [insightsMode, setInsightsMode] = useState("today");
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState("");
  const [crowdInsights, setCrowdInsights] = useState(null);
  const [insightsUpdatedAt, setInsightsUpdatedAt] = useState(null);
  const [selectedHour, setSelectedHour] = useState(null);
  const [selectedPeriod, setSelectedPeriod] = useState("all");
  const [selectedPeakMode, setSelectedPeakMode] = useState("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [stateOptions, setStateOptions] = useState([]);
  const [districtOptions, setDistrictOptions] = useState([]);
  const [townOptions, setTownOptions] = useState([]);
  const [famousOptions, setFamousOptions] = useState([]);

  const [stateLoading, setStateLoading] = useState(false);
  const [districtLoading, setDistrictLoading] = useState(false);
  const [townLoading, setTownLoading] = useState(false);
  const [famousLoading, setFamousLoading] = useState(false);
  const [isFamousOpen, setIsFamousOpen] = useState(false);
  const lastHourClickRef = useRef(0);
  const predictionResultRef = useRef(null);
  const hasPredictionResult = Boolean(result);

  const areaQuery = useMemo(() => buildAreaQuery(form), [form]);
  const timeWeightDetails = crowdInsights?.details?.timeWeight;

  const normalizedHours = useMemo(() => {
    const entries = Array.isArray(timeWeightDetails?.hourHeatmap) ? timeWeightDetails.hourHeatmap : [];
    return entries.map((entry) => ({
      ...entry,
      period: getPeriodForHour(Number(entry.hour)),
      isPeak: Number(entry.value) >= 30
    }));
  }, [timeWeightDetails]);

  const filteredHours = useMemo(() => {
    let next = normalizedHours;
    if (selectedPeriod !== "all") next = next.filter((entry) => entry.period === selectedPeriod);
    if (selectedPeakMode === "peak") next = next.filter((entry) => entry.isPeak);
    if (selectedPeakMode === "offpeak") next = next.filter((entry) => !entry.isPeak);
    return next;
  }, [normalizedHours, selectedPeriod, selectedPeakMode]);

  const groupedFilteredHours = useMemo(() => {
    const labels = {
      night: "Night (00-07)",
      day: "Day (08-15)",
      evening: "Evening (16-23)"
    };
    return ["night", "day", "evening"]
      .map((key) => ({ key, label: labels[key], data: filteredHours.filter((entry) => entry.period === key) }))
      .filter((group) => group.data.length > 0);
  }, [filteredHours]);

  const selectedHourEntry = useMemo(
    () => filteredHours.find((entry) => Number(entry.hour) === Number(selectedHour)) || null,
    [filteredHours, selectedHour]
  );

  const sidebarToMetricMap = useMemo(
    () => ({
      crowdScore: "crowdScore",
      level: "level",
      selectedLocation: "selectedLocation",
      inbox: "traffic",
      settings: "weather",
      weatherEvents: "events",
      weatherTimeWeight: "timeWeight"
    }),
    []
  );

  const metricToSidebarMap = useMemo(
    () => ({
      crowdScore: "crowdScore",
      level: "level",
      selectedLocation: "selectedLocation",
      traffic: "inbox",
      weather: "settings",
      events: "weatherEvents",
      timeWeight: "weatherTimeWeight"
    }),
    []
  );

  const filteredContributionData = useMemo(() => {
    const source = Array.isArray(timeWeightDetails?.contribution) ? timeWeightDetails.contribution : [];
    if (!source.length) return [];
    const hourEntry = selectedHourEntry || filteredHours[0];
    if (!hourEntry) return source;
    const periodKey = hourEntry.period;
    return source.map((item) => {
      const itemKey = String(item.label || "").toLowerCase();
      const mapping = itemKey.includes("morning")
        ? "day"
        : itemKey.includes("afternoon")
          ? "day"
          : itemKey.includes("evening")
            ? "evening"
            : "night";
      const boost = mapping === periodKey ? Math.round((hourEntry.value || 0) * 0.18) : 0;
      return { ...item, score: Math.max(0, Math.min(100, Number(item.score || 0) + boost)) };
    });
  }, [timeWeightDetails, selectedHourEntry, filteredHours]);

  const filteredPeakData = useMemo(() => {
    const source = Array.isArray(timeWeightDetails?.peakVsOffPeak) ? timeWeightDetails.peakVsOffPeak : [];
    if (!source.length) return [];
    const visiblePeakHours = filteredHours.filter((entry) => entry.isPeak);
    const visibleOffPeakHours = filteredHours.filter((entry) => !entry.isPeak);
    const avg = (list) => (list.length ? Math.round(list.reduce((sum, entry) => sum + Number(entry.value || 0), 0) / list.length) : 0);
    const peakAvg = avg(visiblePeakHours);
    const offPeakAvg = avg(visibleOffPeakHours);
    return source.map((item) => {
      const isPeak = String(item.label).toLowerCase().includes("peak") && !String(item.label).toLowerCase().includes("off");
      return {
        ...item,
        value: isPeak ? (peakAvg || Number(item.value || 0)) : (offPeakAvg || Number(item.value || 0)),
        active: (isPeak && selectedPeakMode === "peak") || (!isPeak && selectedPeakMode === "offpeak")
      };
    });
  }, [timeWeightDetails, filteredHours, selectedPeakMode]);

  const handleHourClick = useCallback((hour) => {
    const now = Date.now();
    if (now - lastHourClickRef.current < 120) return;
    lastHourClickRef.current = now;
    setSelectedHour(hour);
    setSelectedPeriod(getPeriodForHour(Number(hour)));
  }, []);

  const handleSidebarNavigation = useCallback((itemKey) => {
    setActiveSidebarItem(itemKey);
    if (itemKey === "overview") {
      predictionResultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const metric = sidebarToMetricMap[itemKey];
    if (!metric) return;

    setExpandedMetric(metric);
    predictionResultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [sidebarToMetricMap]);

  const handleToggleMetric = useCallback((metricKey) => {
    setExpandedMetric((prev) => (prev === metricKey ? "" : metricKey));
  }, []);

  useEffect(() => {
    if (!filteredHours.length) {
      setSelectedHour(null);
      return;
    }
    const exists = filteredHours.some((entry) => Number(entry.hour) === Number(selectedHour));
    if (!exists) setSelectedHour(filteredHours[0].hour);
  }, [filteredHours, selectedHour]);

  useEffect(() => {
    if (!expandedMetric) return;
    const sidebarKey = metricToSidebarMap[expandedMetric];
    if (sidebarKey) setActiveSidebarItem(sidebarKey);
  }, [expandedMetric, metricToSidebarMap]);

  useEffect(() => {
    localStorage.setItem(APP_THEME_KEY, appTheme);
  }, [appTheme]);

  useEffect(() => {
    const q = form.state.trim();
    if (q.length < 2) {
      setStateOptions([]);
      return undefined;
    }

    const timer = setTimeout(async () => {
      try {
        setStateLoading(true);
        const options = await fetchLocationOptions("state", q);
        setStateOptions(uniqueByCaseInsensitive(options));
      } catch {
        setStateOptions([]);
      } finally {
        setStateLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [form.state]);

  useEffect(() => {
    if (!form.state.trim()) {
      setDistrictOptions([]);
      return undefined;
    }

    const q = form.district.trim() || form.state.trim();
    const timer = setTimeout(async () => {
      try {
        setDistrictLoading(true);
        const options = await fetchLocationOptions("district", q, { state: form.state });
        setDistrictOptions(uniqueByCaseInsensitive(options));
      } catch {
        setDistrictOptions([]);
      } finally {
        setDistrictLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [form.state, form.district]);

  useEffect(() => {
    if (!form.state.trim() || !form.district.trim()) {
      setTownOptions([]);
      return undefined;
    }

    const q = form.town.trim() || form.district.trim();
    const timer = setTimeout(async () => {
      try {
        setTownLoading(true);
        const options = await fetchLocationOptions("town", q, {
          state: form.state,
          district: form.district
        });
        setTownOptions(uniqueByCaseInsensitive(options));
      } catch {
        setTownOptions([]);
      } finally {
        setTownLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [form.state, form.district, form.town]);

  useEffect(() => {
    if (areaQuery.length < 2) {
      setFamousOptions([]);
      return undefined;
    }

    const timer = setTimeout(async () => {
      try {
        setFamousLoading(true);
        const options = await fetchNearbyFamousLocations(areaQuery);
        const unique = [];
        const seen = new Set();
        for (const item of options) {
          const key = String(item?.name || "").trim().toLowerCase();
          if (!key || seen.has(key)) continue;
          seen.add(key);
          unique.push(item);
        }
        setFamousOptions(unique);
      } catch {
        setFamousOptions([]);
      } finally {
        setFamousLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [areaQuery]);

  function handleAuthSuccess(data) {
    const next = { token: data.token, user: data.user };
    setSession(next);
    localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    setScreen("app");
  }

  function handleLogout() {
    setSession(null);
    localStorage.removeItem(SESSION_KEY);
    setScreen("auth");
    setResult(null);
    setExpandedMetric("");
    setActiveSidebarItem("overview");
    setError("");
  }

  async function handlePredict(e) {
    e.preventDefault();
    setError("");
    setActiveSidebarItem("overview");
    setExpandedMetric("");
    setInsightsError("");
    setCrowdInsights(null);
    setResult(null);
    setLoading(true);

    try {
      if (!form.state || !form.district || !form.town) {
        throw new Error("Please select state, district and town");
      }
      if (!form.placeName.trim() || !form.date || !form.time) {
        throw new Error("Famous location, date and time are required");
      }

      const data = await predictCrowd({
        placeName: form.placeName.trim(),
        date: form.date,
        time: form.time,
        lat: selectedLocation?.lat,
        lng: selectedLocation?.lng
      });

      setResult(data);
    } catch (err) {
      setError(err.message || "Prediction failed");
    } finally {
      setLoading(false);
    }
  }

  const handleRefreshScore = useCallback(async () => {
    if (!form.placeName.trim() || !form.date || !form.time) {
      throw new Error("Place, date and time are required to refresh score.");
    }

    const lat = selectedLocation?.lat ?? result?.location?.lat;
    const lng = selectedLocation?.lng ?? result?.location?.lng;

    const refreshed = await predictCrowd({
      placeName: form.placeName.trim(),
      date: form.date,
      time: form.time,
      lat,
      lng
    });

    setResult(refreshed);
    return refreshed;
  }, [form.placeName, form.date, form.time, selectedLocation?.lat, selectedLocation?.lng, result?.location?.lat, result?.location?.lng]);

  function toNumberOrZero(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  }

  function renderInsightsForMetric(metricKey) {
    const chartTooltipStyle = {
      borderRadius: 10,
      border: "1px solid var(--cp-result-note-border)",
      background: "var(--cp-result-note-bg)",
      color: "var(--cp-result-value)"
    };
    const details = crowdInsights?.details || {};

    if (insightsLoading) {
      return (
        <div className="insights-skeleton" aria-label="Loading insights">
          <div className="insights-loading">
            <LoaderCircle size={16} className="spin" />
            <span>Loading data...</span>
          </div>
          <div className="insights-skeleton-line" />
          <div className="insights-skeleton-grid">
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
      );
    }

    if (insightsError) {
      return <p className="insights-meta">{insightsError}</p>;
    }

    if (!crowdInsights) {
      return <p className="insights-meta">No data available.</p>;
    }

    if (metricKey === "crowdScore") {
      const series = crowdInsights[insightsMode] || [];
      if (!series.length) return <p className="insights-meta">No crowd data available.</p>;
      return (
        <>
          <div className="crowd-insights-top">
            <div className="crowd-tabs">
              <button type="button" className={insightsMode === "today" ? "active" : ""} onClick={() => setInsightsMode("today")}>Today's Data</button>
              <button type="button" className={insightsMode === "weekly" ? "active" : ""} onClick={() => setInsightsMode("weekly")}>Weekly Trend</button>
              <button type="button" className={insightsMode === "peak" ? "active" : ""} onClick={() => setInsightsMode("peak")}>Peak Hours Analysis</button>
            </div>
            {crowdInsights?.intensity && (
              <span className="intensity-pill" style={{ "--intensity-color": crowdInsights.intensity.color }}>
                {crowdInsights.intensity.label} Intensity
              </span>
            )}
          </div>
          <div className="insights-chart-grid">
            <div className="insights-chart-card">
              <h5>Crowd Trend</h5>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-result-row-border)" />
                  <XAxis dataKey="label" stroke="var(--cp-result-note-text)" />
                  <YAxis stroke="var(--cp-result-note-text)" domain={[0, 100]} />
                  <Tooltip formatter={(val) => [`${val}`, "Crowd Score"]} contentStyle={chartTooltipStyle} />
                  <Line type="monotone" dataKey="score" stroke="#22b8b1" strokeWidth={3} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="insights-chart-card">
              <h5>Intensity Distribution</h5>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-result-row-border)" />
                  <XAxis dataKey="label" stroke="var(--cp-result-note-text)" />
                  <YAxis stroke="var(--cp-result-note-text)" domain={[0, 100]} />
                  <Tooltip formatter={(val) => [`${val}`, "Crowd Score"]} contentStyle={chartTooltipStyle} />
                  <Bar dataKey="score" radius={[8, 8, 0, 0]}>
                    {series.map((entry, idx) => (
                      <Cell key={`${entry.label}-${idx}`} fill={entry.score >= 70 ? "#ef4444" : entry.score >= 40 ? "#f59e0b" : "#22c55e"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="insight-ai-box">
            <Lightbulb size={16} />
            <p>Crowd score reflects real-time traffic, weather, events, and time influence for this location.</p>
          </div>
        </>
      );
    }

    if (metricKey === "level") {
      const levelData = details.level;
      if (!levelData?.trend24?.length) return <p className="insights-meta">No data available.</p>;
      const gaugeValue = Math.max(0, Math.min(100, levelData.gauge?.value || 0));
      return (
        <>
          <div className="insights-chart-grid">
            <div className="insights-chart-card">
              <h5>Crowd Intensity Gauge</h5>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={[{ name: "Level", value: gaugeValue }, { name: "Remaining", value: 100 - gaugeValue }]}
                    dataKey="value"
                    startAngle={180}
                    endAngle={0}
                    cx="50%"
                    cy="86%"
                    innerRadius={62}
                    outerRadius={88}
                    stroke="none"
                  >
                    <Cell fill={levelData.gauge?.color || "#22c55e"} />
                    <Cell fill="color-mix(in srgb, var(--cp-result-note-border) 80%, transparent)" />
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="gauge-label">
                <strong>{levelData.gauge?.label || "N/A"}</strong>
                <span>{gaugeValue}% intensity</span>
              </div>
            </div>
            <div className="insights-chart-card">
              <h5>Last 24 Hours Trend</h5>
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={levelData.trend24}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-result-row-border)" />
                  <XAxis dataKey="label" stroke="var(--cp-result-note-text)" minTickGap={24} />
                  <YAxis stroke="var(--cp-result-note-text)" domain={[0, 100]} />
                  <Tooltip formatter={(val) => [`${val}`, "Intensity"]} contentStyle={chartTooltipStyle} />
                  <Area type="monotone" dataKey="score" stroke={levelData.gauge?.color || "#22b8b1"} fillOpacity={0.2} fill={levelData.gauge?.color || "#22b8b1"} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="insight-ai-box">
            <Lightbulb size={16} />
            <p>{levelData.insight || "Level tracks crowd intensity using the latest trend."}</p>
          </div>
        </>
      );
    }

    if (metricKey === "selectedLocation") {
      const locationData = details.selectedLocation;
      if (!locationData?.center) return <p className="insights-meta">No data available.</p>;
      return (
        <>
          <div className="insights-location-grid">
            <div className="insights-map-card">
              <h5>Map Preview</h5>
              <div className="insights-map-preview">
                {Array.isArray(locationData.heatmap) && locationData.heatmap.map((spot, index) => (
                  <span
                    key={`heat-${index}`}
                    className="heat-dot"
                    style={{
                      left: `${spot.x}%`,
                      top: `${spot.y}%`,
                      opacity: Math.min(0.9, 0.22 + (spot.intensity || 0) / 130)
                    }}
                  />
                ))}
                {Array.isArray(locationData.hotspots) && locationData.hotspots.map((spot) => (
                  <button
                    key={spot.id}
                    type="button"
                    className="map-marker"
                    style={{
                      left: `${40 + ((spot.lng - locationData.center.lng) * 2200)}%`,
                      top: `${45 - ((spot.lat - locationData.center.lat) * 1800)}%`
                    }}
                    title={`${spot.name} (${spot.intensity})`}
                  />
                ))}
                <div className="map-center-pin" title={locationData.center.name} />
              </div>
              <p className="map-meta">{locationData.center.name} ({Number(locationData.center.lat).toFixed(4)}, {Number(locationData.center.lng).toFixed(4)})</p>
            </div>
            <div className="insights-chart-card">
              <h5>Nearby Hotspots</h5>
              <ul className="hotspot-list">
                {(locationData.hotspots || []).map((spot) => (
                  <li key={spot.id}>
                    <span>{spot.name}</span>
                    <strong>{spot.intensity}</strong>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="insight-ai-box">
            <Lightbulb size={16} />
            <p>{locationData.insight || "Nearby hotspots are contributing to crowd concentration."}</p>
          </div>
        </>
      );
    }

    if (metricKey === "traffic") {
      const trafficData = details.traffic;
      if (!trafficData?.hourly?.length) return <p className="insights-meta">No data available.</p>;
      return (
        <>
          <div className="insights-chart-grid">
            <div className="insights-chart-card">
              <h5>Hourly Traffic Trend</h5>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={trafficData.hourly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-result-row-border)" />
                  <XAxis dataKey="label" stroke="var(--cp-result-note-text)" />
                  <YAxis stroke="var(--cp-result-note-text)" domain={[0, 100]} />
                  <Tooltip formatter={(val) => [`${val}`, "Traffic"]} contentStyle={chartTooltipStyle} />
                  <Line type="monotone" dataKey="score" stroke="#0ea5e9" strokeWidth={2.8} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="insights-chart-card">
              <h5>Weekday vs Weekend</h5>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={trafficData.weekdayVsWeekend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-result-row-border)" />
                  <XAxis dataKey="label" stroke="var(--cp-result-note-text)" />
                  <YAxis stroke="var(--cp-result-note-text)" domain={[0, 100]} />
                  <Tooltip formatter={(val) => [`${val}`, "Traffic"]} contentStyle={chartTooltipStyle} />
                  <Bar dataKey="score" fill="#6366f1" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="congestion-pill-row">
            <span className="congestion-label">Congestion Level</span>
            <span className="intensity-pill" style={{ "--intensity-color": trafficData.congestion?.color || "#22c55e" }}>
              {trafficData.congestion?.label} ({trafficData.congestion?.value})
            </span>
          </div>
          <div className="insight-ai-box">
            <Lightbulb size={16} />
            <p>{trafficData.insight || "Traffic currently has major influence on crowd score."}</p>
          </div>
        </>
      );
    }

    if (metricKey === "weather") {
      const weatherData = details.weather;
      if (!weatherData?.condition) return <p className="insights-meta">No data available.</p>;
      return (
        <>
          <div className="weather-stat-grid">
            <div className="weather-stat"><span>Temperature</span><strong>{weatherData.condition.temperature}°C</strong></div>
            <div className="weather-stat"><span>Humidity</span><strong>{weatherData.condition.humidity}%</strong></div>
            <div className="weather-stat"><span>Rain Probability</span><strong>{weatherData.condition.rainProbability}%</strong></div>
            <div className="weather-stat"><span>Condition</span><strong>{weatherData.condition.summary}</strong></div>
          </div>
          <div className="insights-chart-grid weather-chart-grid">
            <div className="insights-chart-card">
              <h5>Temperature Next 6 Hours</h5>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={weatherData.tempNext6h}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-result-row-border)" />
                  <XAxis dataKey="label" stroke="var(--cp-result-note-text)" />
                  <YAxis stroke="var(--cp-result-note-text)" />
                  <Tooltip formatter={(val) => [`${val}°C`, "Temperature"]} contentStyle={chartTooltipStyle} />
                  <Line type="monotone" dataKey="value" stroke="#f97316" strokeWidth={2.8} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="insights-chart-card weather-impact-card">
              <h5>Weather Impact Score</h5>
              <p>{weatherData.impactScore}</p>
            </div>
          </div>
          <div className="insight-ai-box">
            <Lightbulb size={16} />
            <p>{weatherData.insight || "Weather has mild impact on current crowd conditions."}</p>
          </div>
        </>
      );
    }

    if (metricKey === "events") {
      const eventsData = details.events;
      if (!eventsData) return <p className="insights-meta">No data available.</p>;
      return (
        <>
          <div className="insights-chart-grid">
            <div className="insights-chart-card">
              <h5>Active and Upcoming Events</h5>
              {eventsData.active?.length ? (
                <ul className="event-list">
                  {eventsData.active.map((event) => (
                    <li key={`${event.name}-${event.time}`}>
                      <span>{event.name}</span>
                      <small>{event.time}</small>
                      <strong>{event.impact}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="insights-meta">No active events right now.</p>
              )}
            </div>
            <div className="insights-chart-card">
              <h5>Event Impact Score</h5>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={eventsData.impactBars || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-result-row-border)" />
                  <XAxis dataKey="label" stroke="var(--cp-result-note-text)" />
                  <YAxis stroke="var(--cp-result-note-text)" domain={[0, 100]} />
                  <Tooltip formatter={(val) => [`${val}`, "Impact"]} contentStyle={chartTooltipStyle} />
                  <Bar dataKey="score" fill="#f43f5e" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="insights-chart-card">
            <h5>Event Timeline</h5>
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={eventsData.timeline || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-result-row-border)" />
                <XAxis dataKey="label" stroke="var(--cp-result-note-text)" />
                <YAxis stroke="var(--cp-result-note-text)" domain={[0, 100]} />
                <Tooltip formatter={(val) => [`${val}`, "Timeline"]} contentStyle={chartTooltipStyle} />
                <Area type="monotone" dataKey="value" stroke="#ec4899" fill="#ec489933" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="insight-ai-box">
            <Lightbulb size={16} />
            <p>{eventsData.insight || "Events influence the local crowd surge windows."}</p>
          </div>
        </>
      );
    }

    if (metricKey === "timeWeight") {
      const timeData = details.timeWeight;
      if (!timeData?.hourHeatmap?.length || !filteredHours.length) return <p className="insights-meta">No data available.</p>;
      const heatValues = filteredHours.map((entry) => Number(entry.value) || 0);
      const minHeat = Math.min(...heatValues);
      const maxHeat = Math.max(...heatValues);

      const getHeatColor = (value) => {
        const range = Math.max(1, maxHeat - minHeat);
        const ratio = (value - minHeat) / range;
        const hue = Math.round(145 - ratio * 145);
        return `hsl(${hue} 72% 42%)`;
      };
      return (
        <>
          <div className="insights-chart-card">
            <h5>Hour-of-Day Heatmap</h5>
            <div className="time-controls">
              <div className="time-filter-group" role="group" aria-label="Filter by period">
                {[
                  { key: "all", label: "All" },
                  { key: "night", label: "Night" },
                  { key: "day", label: "Day" },
                  { key: "evening", label: "Evening" }
                ].map((period) => (
                  <button
                    key={period.key}
                    type="button"
                    className={`time-filter-btn ${selectedPeriod === period.key ? "active" : ""}`}
                    aria-label={`Show ${period.label} hours`}
                    aria-pressed={selectedPeriod === period.key}
                    onClick={() => setSelectedPeriod(period.key)}
                    disabled={insightsLoading}
                  >
                    {period.label}
                  </button>
                ))}
              </div>
              <div className="time-filter-group" role="group" aria-label="Filter peak mode">
                {[
                  { key: "all", label: "All Hours" },
                  { key: "peak", label: "Peak" },
                  { key: "offpeak", label: "Off-Peak" }
                ].map((peakMode) => (
                  <button
                    key={peakMode.key}
                    type="button"
                    className={`time-filter-btn ${selectedPeakMode === peakMode.key ? "active" : ""}`}
                    aria-label={`Show ${peakMode.label}`}
                    aria-pressed={selectedPeakMode === peakMode.key}
                    onClick={() => setSelectedPeakMode(peakMode.key)}
                    disabled={insightsLoading}
                  >
                    {peakMode.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="hour-heatmap-legend">
              <span>Low</span>
              <div className="hour-heatmap-gradient" />
              <span>High</span>
            </div>
            <div className="hour-heatmap-read-hint">Each block shows hour and time-weight impact score.</div>
            <div className="hour-heatmap">
              {groupedFilteredHours.map((row) => (
                <div key={row.key} className="hour-heatmap-row">
                  <p>{row.label}</p>
                  <div className="hour-heatmap-cells">
                    {row.data.map((entry) => (
                      <button
                        type="button"
                        key={`h-${entry.hour}`}
                        className={`hour-cell ${Number(selectedHour) === Number(entry.hour) ? "selected" : ""}`}
                        aria-label={`Hour ${String(entry.hour).padStart(2, "0")}:00, time weight ${entry.value}, ${getImpactLabel(entry.value)}`}
                        onClick={() => handleHourClick(entry.hour)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleHourClick(entry.hour);
                          }
                        }}
                        style={{ background: getHeatColor(entry.value) }}
                      >
                        <strong>{String(entry.hour).padStart(2, "0")}</strong>
                        <small>{entry.value}</small>
                        <span className="hour-tooltip" role="tooltip">
                          {String(entry.hour).padStart(2, "0")}:00 | Weight {entry.value} | {getImpactLabel(entry.value)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {selectedHourEntry && (
              <p className="hour-selected-meta">
                Selected {String(selectedHourEntry.hour).padStart(2, "0")}:00 ({selectedHourEntry.period}) with weight {selectedHourEntry.value}. {getImpactLabel(selectedHourEntry.value)}.
              </p>
            )}
          </div>
          <div className="insights-chart-grid">
            <div className="insights-chart-card">
              <h5>Time Contribution Graph</h5>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={filteredContributionData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-result-row-border)" />
                  <XAxis dataKey="label" stroke="var(--cp-result-note-text)" />
                  <YAxis stroke="var(--cp-result-note-text)" domain={[0, 100]} />
                  <Tooltip formatter={(val) => [`${val}`, "Contribution"]} contentStyle={chartTooltipStyle} />
                  <Line
                    type="monotone"
                    dataKey="score"
                    stroke="#14b8a6"
                    strokeWidth={2.8}
                    dot={{ r: 3 }}
                    isAnimationActive
                    animationDuration={260}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="insights-chart-card">
              <h5>Peak vs Off-Peak</h5>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={filteredPeakData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-result-row-border)" />
                  <XAxis dataKey="label" stroke="var(--cp-result-note-text)" />
                  <YAxis stroke="var(--cp-result-note-text)" domain={[0, 100]} />
                  <Tooltip formatter={(val) => [`${val}`, "Weight"]} contentStyle={chartTooltipStyle} />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]} isAnimationActive animationDuration={260}>
                    {filteredPeakData.map((entry, idx) => (
                      <Cell key={`${entry.label}-${idx}`} fill={entry.active ? "#0ea5a4" : "#22b8b1"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="insight-ai-box">
            <Lightbulb size={16} />
            <p>{timeData.insight || "Time window impact is stronger in peak commute periods."}</p>
          </div>
        </>
      );
    }

    return <p className="insights-meta">No data available.</p>;
  }

  useEffect(() => {
    const shouldLoad = Boolean(expandedMetric && result && form.placeName);
    if (!shouldLoad) return undefined;

    let cancelled = false;
    let intervalId;
    const loadInsights = async () => {
      setInsightsLoading(true);
      setInsightsError("");
      try {
        const data = await fetchCrowdInsights({
          placeName: result.location?.placeName || form.placeName,
          date: form.date,
          time: form.time,
          lat: selectedLocation?.lat ?? result.location?.lat,
          lng: selectedLocation?.lng ?? result.location?.lng
        });
        if (!cancelled) {
          setCrowdInsights(data);
          setInsightsUpdatedAt(new Date());
        }
      } catch (err) {
        if (!cancelled) {
          setCrowdInsights(null);
          setInsightsError(err.message || "No data available.");
        }
      } finally {
        if (!cancelled) setInsightsLoading(false);
      }
    };

    loadInsights();
    intervalId = setInterval(loadInsights, 60000);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [expandedMetric, form.date, form.time, form.placeName, result, selectedLocation]);

  if (screen === "auth") {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  if (screen === "admin") {
    return <AdminPage token={session?.token} user={session?.user} onBack={() => setScreen("app")} />;
  }

  const userDisplayName = session?.user?.name || session?.user?.email || "Explorer";

  return (
    <div className={`cp-page ${appTheme === "dark" ? "cp-theme-dark" : "cp-theme-light"}`}>
      <main className="container cp-main">
        <section className="cp-lms-layout">
          <aside className="cp-lms-sidebar">
            <div className="cp-lms-logo">
              <span className="cp-lms-logo-cube" />
              <strong>Crowd Predictor</strong>
            </div>

            <nav className="cp-lms-nav">
              <button type="button" className={activeSidebarItem === "overview" ? "active" : ""} onClick={() => handleSidebarNavigation("overview")}><LayoutDashboard size={16} /> Overview</button>
              {hasPredictionResult && (
                <>
                  <button type="button" className={activeSidebarItem === "crowdScore" ? "active" : ""} onClick={() => handleSidebarNavigation("crowdScore")}><BarChart3 size={16} /> Crowd Score</button>
                  <button type="button" className={activeSidebarItem === "level" ? "active" : ""} onClick={() => handleSidebarNavigation("level")}><TrendingUp size={16} /> Level</button>
                  <button type="button" className={activeSidebarItem === "selectedLocation" ? "active" : ""} onClick={() => handleSidebarNavigation("selectedLocation")}><MapPin size={16} /> Selected Location</button>
                  <button type="button" className={activeSidebarItem === "inbox" ? "active" : ""} onClick={() => handleSidebarNavigation("inbox")}><Car size={16} /> Traffic</button>
                  <button type="button" className={activeSidebarItem === "settings" ? "active" : ""} onClick={() => handleSidebarNavigation("settings")}><CloudSun size={16} /> Weather</button>
                  <button type="button" className={activeSidebarItem === "weatherEvents" ? "active" : ""} onClick={() => handleSidebarNavigation("weatherEvents")}><Flag size={16} /> Events</button>
                  <button type="button" className={activeSidebarItem === "weatherTimeWeight" ? "active" : ""} onClick={() => handleSidebarNavigation("weatherTimeWeight")}><Clock3 size={16} /> Time Weight</button>
                </>
              )}
            </nav>

            <div className="cp-lms-side-footer">
              {session?.user?.role === "admin" && (
                <button className="admin-btn" onClick={() => setScreen("admin")}>Admin</button>
              )}
              <button className="logout-btn" onClick={handleLogout}>Logout</button>
            </div>
          </aside>

          <section className="cp-lms-content">
            <div className="cp-lms-topbar">
              <div>
                <h1 className="cp-lms-heading">Hello {userDisplayName}</h1>
                <p className="cp-lms-subheading">Keep learning from live inputs and predict crowd conditions smarter.</p>
              </div>

              <div className="cp-lms-actions">
                <button
                  type="button"
                  className="cp-theme-toggle"
                  aria-label={appTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                  onClick={() => setAppTheme((prev) => (prev === "dark" ? "light" : "dark"))}
                >
                  {appTheme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
                </button>
              </div>
            </div>

            <div className="cp-lms-stat-grid">
              <div className="cp-lms-stat lavender">
                <p>State</p>
                <strong>{form.state || "Select state"}</strong>
              </div>
              <div className="cp-lms-stat sand">
                <p>District</p>
                <strong>{form.district || "Select district"}</strong>
              </div>
              <div className="cp-lms-stat sage">
                <p>Town</p>
                <strong>{form.town || "Select town"}</strong>
              </div>
            </div>

            <form className="predict-form cp-form-card cp-lms-form" onSubmit={handlePredict}>
          <Selector
            label="State"
            value={form.state}
            placeholder="Select state"
            loading={stateLoading}
            options={stateOptions}
            selectedValue={form.state}
              onChange={(value) => {
                setSelectedLocation(null);
                setForm((p) => ({ ...p, state: value, district: "", town: "", placeName: "" }));
              }}
              onSelect={(value) => {
                setSelectedLocation(null);
                setForm((p) => ({ ...p, state: value, district: "", town: "", placeName: "" }));
                setStateOptions([]);
              }}
          />

          <Selector
            label="District"
            value={form.district}
            placeholder={form.state ? "Select district" : "Select district"}
            loading={districtLoading}
            options={districtOptions}
            selectedValue={form.district}
            disabled={!form.state}
              onChange={(value) => {
                setSelectedLocation(null);
                setForm((p) => ({ ...p, district: value, town: "", placeName: "" }));
              }}
              onSelect={(value) => {
                setSelectedLocation(null);
                setForm((p) => ({ ...p, district: value, town: "", placeName: "" }));
                setDistrictOptions([]);
              }}
          />

          <Selector
            label="Town"
            value={form.town}
            placeholder={form.district ? "Select town" : "Select town"}
            loading={townLoading}
            options={townOptions}
            selectedValue={form.town}
            disabled={!form.state || !form.district}
              onChange={(value) => {
                setSelectedLocation(null);
                setForm((p) => ({ ...p, town: value, placeName: "" }));
              }}
              onSelect={(value) => {
                setSelectedLocation(null);
                setForm((p) => ({ ...p, town: value, placeName: "" }));
                setTownOptions([]);
              }}
            />

          <div className="selector-block">
            <label>Famous Location</label>
            <input
              type="text"
              placeholder="Select from nearby famous places"
              value={form.placeName}
              onFocus={() => setIsFamousOpen(true)}
              onBlur={() => setTimeout(() => setIsFamousOpen(false), 120)}
              onChange={(e) => {
                setSelectedLocation(null);
                setForm((p) => ({ ...p, placeName: e.target.value }));
              }}
            />
            {isFamousOpen && famousLoading && <div className="selector-hint">Loading nearby famous places...</div>}
            {isFamousOpen && !famousLoading && famousOptions.length > 0 && (
              <div className="selector-options">
                {famousOptions.map((loc) => (
                  <button
                    type="button"
                    key={loc.id}
                    className={`selector-option ${form.placeName.toLowerCase() === String(loc.name).toLowerCase() ? "selected" : ""}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setSelectedLocation(loc);
                      setForm((p) => ({ ...p, placeName: loc.name }));
                      setFamousOptions([]);
                      setIsFamousOpen(false);
                    }}
                  >
                    <span>{loc.name}</span>
                    <small>{Math.round((loc.distanceMeters || 0) / 100) / 10} km away</small>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="selector-block selector-inline">
            <label>Date</label>
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
            />
          </div>

          <div className="selector-block selector-inline">
            <label>Time</label>
            <input
              type="time"
              value={form.time}
              onChange={(e) => setForm((p) => ({ ...p, time: e.target.value }))}
            />
          </div>

              <button className="predict-submit-btn" type="submit" disabled={loading}>{loading ? "Predicting..." : "Predict Crowd"}</button>
            </form>

            {error && <p className="auth-message">{error}</p>}

            <div ref={predictionResultRef}>
              <PredictionResult
                result={result}
                form={form}
                expandedMetric={expandedMetric}
                onToggleMetric={handleToggleMetric}
                insightsUpdatedAt={insightsUpdatedAt}
                renderInsightsForMetric={renderInsightsForMetric}
                toNumberOrZero={toNumberOrZero}
                onRefreshScore={handleRefreshScore}
              />
            </div>
          </section>

          <aside className="cp-lms-right">
            <div className="cp-profile-card">
              <h4>Profile</h4>
              <div className="cp-profile-avatar">{String(userDisplayName).slice(0, 1).toUpperCase()}</div>
              <strong>{userDisplayName}</strong>
              <p>{session?.user?.role === "admin" ? "Admin User" : "Verified User"}</p>
            </div>

            <div className="cp-mini-calendar">
              <h4>Today</h4>
              <p>{new Date(form.date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
              <p>Prediction time: {form.time}</p>
            </div>

            <div className="cp-quick-list">
              <h4>Quick Insights</h4>
              <ul>
                <li>Location: {form.placeName || "Pick a famous location"}</li>
                <li>Traffic score: {result ? result.breakdown.traffic : "-"}</li>
                <li>Weather score: {result ? result.breakdown.weather : "-"}</li>
                <li>Events score: {result ? result.breakdown.events : "-"}</li>
              </ul>
            </div>
          </aside>
        </section>
      </main>
    </div>
  );
}





