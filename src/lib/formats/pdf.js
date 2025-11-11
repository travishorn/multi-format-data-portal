import { FormatConverter } from "./base.js";
// @ts-ignore - pdfkit doesn't have types
import PDFDocument from "pdfkit";

/** @typedef {import('./base.js').ConvertOptions} ConvertOptions */

export class PDFConverter extends FormatConverter {
  getMimeType() {
    return "application/pdf";
  }

  getExtension() {
    return "pdf";
  }

  getAlternativeMimeTypes() {
    return [];
  }

  getName() {
    return "PDF";
  }

  /**
   * @param {Array<Record<string, any>>} data
   * @param {ConvertOptions} [options]
   */
  async convert(data, options = {}) {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: "LETTER",
          margin: 50,
          info: {
            Title: options.resourceDescription || "Data Export",
            Author: "Data Portal",
            Subject: "Data Export",
            Creator: "Data Portal API",
          },
        });

        /** @type {Buffer[]} */
        const buffers = [];
        doc.on("data", (/** @type {Buffer} */ chunk) => buffers.push(chunk));
        doc.on("end", () => {
          // @ts-ignore - Buffer.concat works with Buffer[] even though types are strict
          const pdfBuffer = Buffer.concat(buffers);
          resolve(pdfBuffer);
        });
        doc.on("error", reject);

        // Helper function to check if a value is numeric
        const isNumeric = (/** @type {any} */ value) => {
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
          return (
            !isNaN(parsed) && isFinite(parsed) && cleaned === String(parsed)
          );
        };

        // Title
        const title = options.resourceDescription || "Data Export";
        doc.fontSize(20).font("Helvetica-Bold").text(title, {
          align: "left",
        });
        doc.moveDown(0.5);

        if (!Array.isArray(data) || data.length === 0) {
          doc.fontSize(12).font("Helvetica").text("No data available.");
          doc.end();
          return;
        }

        // Get headers
        const headers = Object.keys(data[0]);

        // Detect numeric columns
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

          numericColumns[header] = nonEmptyValues.every((val) =>
            isNumeric(val),
          );
        });

        // Calculate column widths
        const pageWidth = doc.page.width - 100; // Account for margins
        const columnCount = headers.length;
        const columnWidth = pageWidth / columnCount;
        const cellPadding = 5;

        // Table settings
        const rowHeight = 25;
        const headerHeight = 30;
        let currentY = doc.y;
        const startX = 50;
        const pageHeight = doc.page.height - 100;

        // Draw table header
        doc.rect(startX, currentY, pageWidth, headerHeight).fill("#f0f0f0");
        doc.strokeColor("#cccccc").lineWidth(1);

        headers.forEach((header, index) => {
          const x = startX + index * columnWidth;
          const isNumeric = numericColumns[header];

          // Draw cell border
          doc
            .moveTo(x, currentY)
            .lineTo(x, currentY + headerHeight)
            .stroke();

          // Draw text
          doc
            .fontSize(10)
            .font("Helvetica-Bold")
            .fillColor("#000000")
            .text(
              String(header),
              x + cellPadding,
              currentY + headerHeight / 2 - 5,
              {
                width: columnWidth - cellPadding * 2,
                align: isNumeric ? "right" : "left",
              },
            );
        });

        // Draw bottom border of header
        doc
          .moveTo(startX, currentY + headerHeight)
          .lineTo(startX + pageWidth, currentY + headerHeight)
          .stroke();

        currentY += headerHeight;

        // Track current page number
        let currentPage = 1;

        // Helper function to add footer to current page
        const addFooter = () => {
          const page = doc.page;
          const oldY = doc.y;
          doc
            .fontSize(8)
            .font("Helvetica")
            .fillColor("#666666")
            .text(`Page ${currentPage}`, page.width / 2, page.height - 30, {
              align: "center",
            });
          doc.text(
            `Generated ${new Date().toLocaleString()}`,
            page.width / 2,
            page.height - 20,
            {
              align: "center",
            },
          );
          doc.y = oldY; // Restore Y position
        };

        // Draw data rows
        data.forEach((row, rowIndex) => {
          // Check if we need a new page
          if (currentY + rowHeight > pageHeight) {
            // Add footer to current page before moving to next
            addFooter();

            doc.addPage();
            currentPage++;
            currentY = 50;

            // Redraw header on new page
            doc.rect(startX, currentY, pageWidth, headerHeight).fill("#f0f0f0");
            headers.forEach((header, index) => {
              const x = startX + index * columnWidth;
              const isNumeric = numericColumns[header];

              doc
                .moveTo(x, currentY)
                .lineTo(x, currentY + headerHeight)
                .stroke();

              doc
                .fontSize(10)
                .font("Helvetica-Bold")
                .fillColor("#000000")
                .text(
                  String(header),
                  x + cellPadding,
                  currentY + headerHeight / 2 - 5,
                  {
                    width: columnWidth - cellPadding * 2,
                    align: isNumeric ? "right" : "left",
                  },
                );
            });

            doc
              .moveTo(startX, currentY + headerHeight)
              .lineTo(startX + pageWidth, currentY + headerHeight)
              .stroke();

            currentY += headerHeight;
          }

          // Alternate row colors
          const fillColor = rowIndex % 2 === 0 ? "#ffffff" : "#f9f9f9";
          doc.rect(startX, currentY, pageWidth, rowHeight).fill(fillColor);

          // Draw cell borders and content
          headers.forEach((header, index) => {
            const x = startX + index * columnWidth;
            const isNumeric = numericColumns[header];
            const value = /** @type {Record<string, any>} */ (row)[header];
            const displayValue =
              value === null || value === undefined ? "" : String(value);

            // Draw cell border
            doc
              .moveTo(x, currentY)
              .lineTo(x, currentY + rowHeight)
              .stroke();

            // Draw text
            doc
              .fontSize(9)
              .font("Helvetica")
              .fillColor("#000000")
              .text(displayValue, x + cellPadding, currentY + 5, {
                width: columnWidth - cellPadding * 2,
                align: isNumeric ? "right" : "left",
                ellipsis: true,
              });
          });

          // Draw bottom border of row
          doc
            .moveTo(startX, currentY + rowHeight)
            .lineTo(startX + pageWidth, currentY + rowHeight)
            .stroke();

          currentY += rowHeight;
        });

        // Add footer to the last page
        addFooter();

        doc.end();
      } catch (error) {
        reject(error);
      }
    });
  }
}
