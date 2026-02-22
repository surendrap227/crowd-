import { memo } from "react";
import { ChevronDown } from "lucide-react";

function PredictionAccordionItem({
  metricKey,
  label,
  icon,
  value,
  valueClassName = "",
  isOpen,
  onToggle,
  note,
  children,
  renderContent
}) {
  const panelId = `result-panel-${metricKey}`;

  return (
    <div className={`result-row-group ${isOpen ? "open" : ""}`}>
      <div
        className={`result-row ${metricKey === "crowdScore" ? "result-score-row" : ""}`}
        role="button"
        tabIndex={0}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle();
          }
        }}
        aria-expanded={isOpen}
        aria-controls={panelId}
      >
        <div className="result-left">
          <button
            type="button"
            className={`result-expand-arrow ${isOpen ? "expanded" : ""}`}
            aria-label={isOpen ? `Collapse ${label} details` : `Expand ${label} details`}
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
          >
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          <span className="result-icon" aria-hidden="true">{icon}</span>
          <span className="result-label">{label}</span>
        </div>
        <div className={`result-value ${valueClassName}`.trim()}>{value}</div>
      </div>

      <div id={panelId} className={`result-note-wrap ${isOpen ? "open" : ""}`}>
        <div className="result-note-inner">
          <div className="result-note-box">
            <h4>Note</h4>
            {note.map((line) => (
              <p key={`${metricKey}-${line}`}>{line}</p>
            ))}
            {isOpen && <div className="crowd-insights-panel">{renderContent ? renderContent() : children}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

export default memo(PredictionAccordionItem);
