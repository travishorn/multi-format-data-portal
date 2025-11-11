import { FormatConverter } from "./base.js";

/** @typedef {import('./base.js').ConvertOptions} ConvertOptions */

export class HTMLConverter extends FormatConverter {
  getMimeType() {
    return "text/html";
  }

  getExtension() {
    return "html";
  }

  getAlternativeMimeTypes() {
    return ["application/xhtml+xml"];
  }

  getName() {
    return "HTML";
  }

  /**
   * @param {Array<Record<string, any>>} data
   * @param {ConvertOptions} [options]
   */
  async convert(data, options = {}) {
    if (!Array.isArray(data) || data.length === 0) {
      // Return empty table structure
      return Buffer.from(this._buildHTMLDocument([], ""), "utf-8");
    }

    // Get headers from first object
    const headers = Object.keys(data[0]);

    // Helper function to escape HTML entities
    /**
     * @param {any} value
     * @returns {string}
     */
    const escapeHTML = (value) => {
      if (value === null || value === undefined) {
        return "";
      }
      const str = String(value);
      return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    };

    // Detect numeric columns for better styling
    /**
     * @param {any} value
     * @returns {boolean}
     */
    const isNumeric = (value) => {
      if (value === null || value === undefined || value === "") {
        return false;
      }
      if (typeof value === "number") {
        return !isNaN(value) && isFinite(value);
      }
      const str = String(value).trim();
      if (str === "") return false;
      const cleaned = str.replace(/,/g, "").replace(/\s/g, "");
      const parsed = parseFloat(cleaned);
      return !isNaN(parsed) && isFinite(parsed) && cleaned === String(parsed);
    };

    /** @type {Record<string, boolean>} */
    const numericColumns = {};
    headers.forEach((header) => {
      const allValues = data.map(
        (row) => /** @type {Record<string, any>} */ (row)[header],
      );
      const nonEmptyValues = allValues.filter(
        (val) => val !== null && val !== undefined && val !== "",
      );

      if (nonEmptyValues.length === 0) {
        numericColumns[header] = false;
        return;
      }

      numericColumns[header] = nonEmptyValues.every((val) => isNumeric(val));
    });

    // Build HTML table
    let html = "<table>\n";

    // Table header
    html += "  <thead>\n    <tr>\n";
    headers.forEach((header) => {
      const isNumericCol = numericColumns[header];
      const alignClass = isNumericCol ? ' class="numeric"' : "";
      html += `      <th${alignClass}>${escapeHTML(header)}</th>\n`;
    });
    html += "    </tr>\n  </thead>\n";

    // Table body
    html += "  <tbody>\n";
    data.forEach((row, index) => {
      html += `    <tr${index % 2 === 1 ? ' class="even"' : ""}>\n`;
      headers.forEach((header) => {
        const value = escapeHTML(
          /** @type {Record<string, any>} */ (row)[header],
        );
        const isNumericCol = numericColumns[header];
        const alignClass = isNumericCol ? ' class="numeric"' : "";
        html += `      <td${alignClass}>${value}</td>\n`;
      });
      html += "    </tr>\n";
    });
    html += "  </tbody>\n";
    html += "</table>\n";

    return Buffer.from(
      this._buildHTMLDocument(headers, html, options.resourceDescription),
      "utf-8",
    );
  }

  /**
   * @param {string[]} headers
   * @param {string} tableHTML
   * @param {string} [description]
   */
  _buildHTMLDocument(headers, tableHTML, description = "") {
    const title =
      description || (headers.length > 0 ? "Data Export" : "Empty Dataset");

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${this._escapeHTML(title)}</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      background-color: #f5f5f5;
      padding: 20px;
    }
    
    main {
      max-width: 100%;
      margin: 0 auto;
      background-color: white;
      border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
      overflow: hidden;
    }
    
    header {
      padding: 20px;
      background-color: #f8f9fa;
      border-bottom: 1px solid #dee2e6;
    }
    
    header h1 {
      font-size: 24px;
      font-weight: 600;
      color: #212529;
    }
    
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 14px;
    }
    
    thead {
      background-color: #f8f9fa;
    }
    
    th {
      padding: 12px;
      text-align: left;
      font-weight: 600;
      color: #495057;
      border-bottom: 2px solid #dee2e6;
      white-space: nowrap;
    }
    
    th.numeric {
      text-align: right;
    }
    
    tbody tr {
      border-bottom: 1px solid #e9ecef;
    }
    
    tbody tr:hover {
      background-color: #f8f9fa;
    }
    
    tbody tr.even {
      background-color: #ffffff;
    }
    
    tbody tr.even:hover {
      background-color: #f8f9fa;
    }
    
    td {
      padding: 10px 12px;
      border-bottom: 1px solid #e9ecef;
    }
    
    td.numeric {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    
    @media (max-width: 768px) {
      body {
        padding: 10px;
      }
      
      header {
        padding: 15px;
      }
      
      main {
        padding: 15px;
      }
      
      table {
        font-size: 12px;
      }
      
      th,
      td {
        padding: 8px;
      }
    }
    
    footer {
      padding: 15px 20px;
      background-color: #f8f9fa;
      border-top: 1px solid #dee2e6;
      font-size: 12px;
      color: #6c757d;
      text-align: center;
    }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>${this._escapeHTML(title)}</h1>
    </header>
${tableHTML}
    <footer>
      Generated ${new Date().toLocaleString()}
    </footer>
  </main>
</body>
</html>`;
  }

  /**
   * @param {any} str
   * @returns {string}
   */
  _escapeHTML(str) {
    if (str === null || str === undefined) {
      return "";
    }
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
}
