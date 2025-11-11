import ExcelJS from "exceljs";
import { FormatConverter } from "./base.js";

/** @typedef {import('./base.js').ConvertOptions} ConvertOptions */

export class XLSXConverter extends FormatConverter {
  getMimeType() {
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }

  getExtension() {
    return "xlsx";
  }

  getAlternativeMimeTypes() {
    return ["application/excel", "application/xlsx"];
  }

  getName() {
    return "XLSX";
  }

  /**
   * @param {Array<Record<string, any>>} data
   * @param {ConvertOptions} [options]
   */
  async convert(data, options = {}) {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(
      String(options.sheetName || "Sheet1"),
    );

    if (!Array.isArray(data) || data.length === 0) {
      // Return empty workbook with just headers
      return await this._workbookToBuffer(workbook);
    }

    // Get headers from first object
    const headers = Object.keys(data[0]);

    // Add header row
    worksheet.addRow(headers);

    // Style the header row
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE0E0E0" },
    };

    // Add data rows
    data.forEach((row) => {
      const rowData = headers.map(
        (header) => /** @type {Record<string, any>} */ (row)[header] ?? "",
      );
      worksheet.addRow(rowData);
    });

    // Auto-fit columns
    worksheet.columns.forEach((column) => {
      if (!column || !column.eachCell) {
        return;
      }
      let maxLength = 10;
      column.eachCell({ includeEmpty: false }, (cell) => {
        const columnLength = cell.value ? cell.value.toString().length : 10;
        if (columnLength > maxLength) {
          maxLength = columnLength;
        }
      });
      if (column.width !== undefined) {
        column.width = Math.min(maxLength + 2, 50); // Cap at 50 characters
      }
    });

    return await this._workbookToBuffer(workbook);
  }

  /**
   * @param {any} workbook
   * @returns {Promise<Buffer>}
   */
  async _workbookToBuffer(workbook) {
    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }
}
