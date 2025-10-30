import React, { useEffect } from "react";
import { useNavigate, Outlet, useLocation } from "react-router-dom";
import axios from "axios";
import HotelPhoto3 from "../assets/images/HotelPhoto3.png";
import "./DashboardPage.css";
import { FaFileExcel, FaPrint } from "react-icons/fa";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import ExcelJS from "exceljs";

const API_BASE_URL =
  process.env.REACT_APP_API_BASE_URL || `http://${window.location.hostname}:8000`;

const DashboardPage = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const exportToExcel = async () => {
    const table = document.querySelector(".content-area table");
    if (!table) return alert("No table found to export.");

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("DashboardData");

    const path = window.location.pathname;
    let title = "Dashboard Data";
    if (path.includes("bookings")) title = "Guest Booking Details";
    else if (path.includes("payments")) title = "Payment Report";
    else if (path.includes("debtor")) title = "Debtor Report";
    else if (path.includes("events")) title = "Event Report";
    else if (path.includes("daily")) title = "Daily Payment Summary";
    else if (path.includes("eventpayment")) title = "Event Payment Report";

    const headers = Array.from(table.querySelectorAll("thead th")).map((th) =>
      th.innerText.trim()
    );
    const colCount = headers.length;

    // Title
    sheet.mergeCells(1, 1, 1, colCount);
    const titleCell = sheet.getCell("A1");
    titleCell.value = title;
    titleCell.font = { size: 14, bold: true };
    titleCell.alignment = { vertical: "middle", horizontal: "center" };

    // Table headers
    sheet.addRow(headers).font = { bold: true };

    const rows = Array.from(table.querySelectorAll("tbody tr")).map((tr) =>
      Array.from(tr.querySelectorAll("td")).map((td) => td.innerText.trim())
    );
    rows.forEach((row) => sheet.addRow(row));

    // Style cells and auto width
    sheet.eachRow((row) => {
      row.eachCell((cell) => {
        cell.border = {
          top: { style: "thin" },
          left: { style: "thin" },
          bottom: { style: "thin" },
          right: { style: "thin" },
        };
        cell.alignment = { vertical: "middle", horizontal: "left" };
      });
    });

    sheet.columns.forEach((col) => {
      let maxLength = 10;
      col.eachCell({ includeEmpty: true }, (cell) => {
        const val = cell.value ? cell.value.toString() : "";
        maxLength = Math.max(maxLength, val.length);
      });
      col.width = maxLength + 2;
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    saveAs(blob, `${title.replace(/\s+/g, "_").toLowerCase()}.xlsx`);
  };

  const printContent = () => {
    const content = document.querySelector(".content-area");
    if (!content) return;

    const printWindow = window.open("", "_blank");
    printWindow.document.write("<html><head><title>Print</title></head><body>");
    printWindow.document.write(content.innerHTML);
    printWindow.document.write("</body></html>");
    printWindow.document.close();
    printWindow.print();
  };

  const handleBackupClick = async () => {
    const confirmBackup = window.confirm("Are you sure you want to back up the database?");
    if (!confirmBackup) return;

    try {
      const token = localStorage.getItem("token");
      const response = await fetch(`${API_BASE_URL}/backup/db`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        const text = await response.text();
        alert(`❌ Backup failed: ${text}`);
        return;
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");

      const disposition = response.headers.get("Content-Disposition");
      const match = disposition?.match(/filename="?([^"]+)"?/);
      const filename = match?.[1] || "backup.sql";

      a.href = url;
      a.download = filename;
      a.click();
      window.URL.revokeObjectURL(url);

      alert(`✅ Backup downloaded: ${filename}`);
    } catch (error) {
      alert(`❌ Backup failed: ${error.message}`);
    }
  };

  const menu = [
    { name: "🙎 Users", path: "/dashboard/users" },
    { name: "🍷 Location", path: "/bar" },
    { name: "🏪 Warehouse", path: "/store" },
  ];

  return (
    <div className="dashboard-container">
      <aside className="sidebar">
        <h2 className="sidebar-title">MENU</h2>
        <nav>
          {menu.map((item) => (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className="sidebar-button"
            >
              {item.name}
            </button>
          ))}

          <button
            onClick={handleBackupClick}
            className="sidebars-button"
            style={{ marginTop: "15px" }}
          >
            💾 Backup
          </button>
        </nav>
      </aside>

      

      <main className="main-content">
        <header className="header">
          <h1 className="header-title">🏠 Hotel Management Dashboard</h1>
          <div className="header-actions">
            <button onClick={exportToExcel} className="action-button">
              <FaFileExcel style={{ marginRight: "5px" }} />
              Export to Excel
            </button>
            <button onClick={printContent} className="action-button">
              <FaPrint style={{ marginRight: "5px" }} />
              Print
            </button>
            <button onClick={() => navigate("/logout")} className="logout-button">
              🚪 Logout
            </button>
          </div>
        </header>

        <section
          className="content-area"
          style={{
            backgroundImage:
              location.pathname === "/dashboard" ? `url(${HotelPhoto3})` : "none",
          }}
        >
          <Outlet />
        </section>
      </main>
    </div>
  );
};

export default DashboardPage;
