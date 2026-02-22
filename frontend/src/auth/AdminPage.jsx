import { useEffect, useState } from "react";
import { getAdminSummary } from "./authApi";

export default function AdminPage({ token, user, onBack }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    getAdminSummary(token)
      .then((res) => {
        if (mounted) setData(res);
      })
      .catch((err) => {
        if (mounted) setError(err.message || "Failed to load admin data");
      });

    return () => {
      mounted = false;
    };
  }, [token]);

  return (
    <div className="admin-page container">
      <div className="admin-header">
        <h2>Admin Dashboard</h2>
        <p>Signed in as {user?.name || user?.email}</p>
      </div>

      <button className="back-btn" onClick={onBack}>Back to app</button>

      {error && <p className="auth-message">{error}</p>}

      {!data && !error && <p>Loading admin data...</p>}

      {data && (
        <>
          <div className="admin-stats">
            <div>Total users: {data.stats.totalUsers}</div>
            <div>Admins: {data.stats.admins}</div>
            <div>Verified emails: {data.stats.verifiedEmails}</div>
          </div>

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>{u.email || "-"}</td>
                    <td>{u.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
