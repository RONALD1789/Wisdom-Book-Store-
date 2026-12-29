import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import type { Book } from '../src/types.ts';

export const PRIVATE_STORAGE_DIR = path.resolve(process.cwd(), 'private_storage');
export const PRIVATE_PDF_DIR = path.resolve(PRIVATE_STORAGE_DIR, 'pdfs');
export const PRIVATE_UPLOADS_COVERS_DIR = path.resolve(PRIVATE_STORAGE_DIR, 'covers');

export function ensurePrivateDirs(): void {
  fs.mkdirSync(PRIVATE_PDF_DIR, { recursive: true });
  fs.mkdirSync(PRIVATE_UPLOADS_COVERS_DIR, { recursive: true });
}

export function getBookPdfPath(bookId: string): string {
  const safeId = bookId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) {
    throw new Error('Invalid book identifier');
  }
  const resolved = path.resolve(PRIVATE_PDF_DIR, `${safeId}.pdf`);
  if (!resolved.startsWith(PRIVATE_PDF_DIR + path.sep)) {
    throw new Error('Invalid file path');
  }
  return resolved;
}

export async function generateBookPdf(book: Book, targetPath?: string): Promise<number> {
  ensurePrivateDirs();
  const outPath = targetPath ?? getBookPdfPath(book.id);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A5',
      margin: 46,
      info: {
        Title: book.title,
        Author: book.author,
        Subject: book.category,
        Creator: 'Wisdom Book Store',
        Producer: 'Wisdom Book Store Digital Editions',
      },
    });

    const stream = fs.createWriteStream(outPath);
    doc.pipe(stream);

    // Page 1: Navy & Gold Cover Page
    doc.rect(0, 0, doc.page.width, doc.page.height).fill('#0B1F3A');
    doc
      .rect(24, 24, doc.page.width - 48, doc.page.height - 48)
      .lineWidth(1.2)
      .stroke('#C6973F');
    doc
      .rect(30, 30, doc.page.width - 60, doc.page.height - 60)
      .lineWidth(0.5)
      .stroke('#C6973F');

    doc
      .fillColor('#D8AF5E')
      .font('Helvetica')
      .fontSize(9)
      .text('WISDOM BOOK STORE EDITION', 46, 68, {
        align: 'center',
        width: doc.page.width - 92,
      });

    doc
      .fillColor('#FFFFFF')
      .font('Times-Bold')
      .fontSize(26)
      .text(book.title, 46, 175, {
        align: 'center',
        width: doc.page.width - 92,
      });

    if (book.subtitle) {
      doc
        .fillColor('#D6DEEA')
        .font('Times-Italic')
        .fontSize(12)
        .text(book.subtitle, 56, doc.y + 14, {
          align: 'center',
          width: doc.page.width - 112,
        });
    }

    doc
      .moveTo(doc.page.width / 2 - 36, doc.y + 26)
      .lineTo(doc.page.width / 2 + 36, doc.y + 26)
      .lineWidth(1)
      .stroke('#C6973F');

    doc
      .fillColor('#D8AF5E')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text(book.author, 46, doc.page.height - 125, {
        align: 'center',
        width: doc.page.width - 92,
      });

    doc
      .fillColor('#B5C2D6')
      .font('Helvetica')
      .fontSize(8)
      .text(`${book.category}  |  ${book.publishedYear}`, 46, doc.page.height - 96, {
        align: 'center',
        width: doc.page.width - 92,
      });

    // Page 2: Copyright & Edition Info
    doc.addPage();
    doc.fillColor('#0B1F3A').font('Times-Bold').fontSize(16).text(book.title);
    if (book.subtitle) {
      doc.moveDown(0.3).fillColor('#4A5D75').font('Times-Italic').fontSize(11).text(book.subtitle);
    }
    doc.moveDown(1.5);
    doc
      .fillColor('#1E293B')
      .font('Helvetica')
      .fontSize(9.5)
      .text(`Author: ${book.author}`)
      .text(`Category: ${book.category}`)
      .text(`Format: ${book.format}`)
      .text(`Language: ${book.language}`)
      .text(`Pages (Full Edition): ${book.pages}`)
      .text(`Published: ${book.publishedYear}`);
    if (book.isbn) {
      doc.text(`ISBN: ${book.isbn}`);
    }

    doc.moveDown(1.5);
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#475569')
      .text(
        'Published & Distributed by Wisdom Book Store, Kampala, Uganda.\nAll rights reserved. This digital copy is licensed strictly to the verified purchaser. Redistribution, public upload, or resale without written permission is prohibited.',
        { lineGap: 4 }
      );

    doc.moveDown(1.5);
    doc
      .moveTo(46, doc.y)
      .lineTo(doc.page.width - 46, doc.y)
      .lineWidth(0.5)
      .stroke('#CBD5E1');
    doc.moveDown(1);

    doc.fillColor('#0B1F3A').font('Helvetica-Bold').fontSize(9.5).text('Reader Support');
    doc
      .moveDown(0.3)
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(9)
      .text('MTN Uganda: 0792335383')
      .text('Airtel Uganda: 0759140389')
      .text('Email: wandyakaronald0@gmail.com');

    // Page 3: Overview & Chapter Excerpt
    doc.addPage();
    doc
      .fillColor('#9E7426')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('EDITION OVERVIEW', { characterSpacing: 1.5 });
    doc.moveDown(0.5);
    doc.fillColor('#0B1F3A').font('Times-Bold').fontSize(18).text('About This Book');
    doc.moveDown(0.7);
    doc
      .fillColor('#1F2937')
      .font('Times-Roman')
      .fontSize(11)
      .text(book.description, { lineGap: 5, align: 'left' });

    doc.moveDown(1.2);
    doc.fillColor('#0B1F3A').font('Times-Bold').fontSize(13).text('Key Takeaway');
    doc.moveDown(0.4);
    doc
      .fillColor('#334155')
      .font('Times-Italic')
      .fontSize(10.5)
      .text(book.summary, { lineGap: 5 });

    doc.moveDown(1.4);
    doc
      .moveTo(46, doc.y)
      .lineTo(doc.page.width - 46, doc.y)
      .lineWidth(0.6)
      .stroke('#C6973F');
    doc.moveDown(1.1);

    doc
      .fillColor('#9E7426')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('FEATURED CHAPTER EXCERPT', { characterSpacing: 1.5 });
    doc.moveDown(0.5);
    doc
      .fillColor('#1E293B')
      .font('Times-Roman')
      .fontSize(11)
      .text(book.previewExcerpt, { lineGap: 5.5 });

    // Page 4: Study Notes & Reflection Prompt
    doc.addPage();
    doc
      .fillColor('#9E7426')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('PERSONAL STUDY GUIDE', { characterSpacing: 1.5 });
    doc.moveDown(0.5);
    doc.fillColor('#0B1F3A').font('Times-Bold').fontSize(18).text('Applying What You Read');
    doc.moveDown(0.8);
    const prompts = [
      '1. What single idea or principle stood out most clearly as you read the opening chapter?',
      '2. Which habit, conversation, or decision this week will change because of this insight?',
      '3. Who in your family, team, or study group would benefit from discussing this chapter with you?',
    ];
    for (const prompt of prompts) {
      doc.fillColor('#0B1F3A').font('Times-Bold').fontSize(10.5).text(prompt, { lineGap: 4 });
      doc.moveDown(0.5);
      for (let i = 0; i < 4; i++) {
        const y = doc.y + 8;
        doc
          .moveTo(46, y)
          .lineTo(doc.page.width - 46, y)
          .lineWidth(0.4)
          .stroke('#CBD5E1');
        doc.moveDown(1.3);
      }
      doc.moveDown(0.5);
    }

    doc.end();

    stream.on('finish', () => {
      try {
        const stat = fs.statSync(outPath);
        resolve(stat.size);
      } catch (err) {
        reject(err);
      }
    });
    stream.on('error', reject);
  });
}
