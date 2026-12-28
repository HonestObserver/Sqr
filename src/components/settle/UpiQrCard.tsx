'use client';

import { QRCodeSVG } from 'qrcode.react';

export function UpiQrCard({
  payload,
  recipientName,
  handle,
  amountFormatted,
}: {
  payload: string;
  recipientName: string;
  handle: string;
  amountFormatted: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="rounded-xl border border-line bg-white p-3">
        <QRCodeSVG
          value={payload}
          level="M"
          size={208}
          marginSize={2}
          bgColor="#FFFFFF"
          fgColor="#0A0A0B"
        />
      </div>
      <div className="text-center">
        <p className="text-xs font-medium text-ink">{recipientName}</p>
        <p className="tabular-nums mt-0.5 text-xs text-ink-muted">
          {handle}
          {amountFormatted ? ` · ${amountFormatted}` : ''}
        </p>
      </div>
    </div>
  );
}
