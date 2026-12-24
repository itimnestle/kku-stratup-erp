import { Copy, ExternalLink, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { encode } from 'uqr';
import { Sheet, useConfirm, useToast } from '../../../ui/Sheet';
import { Button, ErrorNote, Spinner } from '../../../ui/primitives';
import { messageOf, v1 } from '../../api';

interface CardToken {
  token: string;
  issuedAt: string;
}

/** QR as one SVG path: dark modules on white, with the 4-module quiet zone scanners expect. */
function QrCode({ value, label }: { value: string; label: string }) {
  const { d, size } = useMemo(() => {
    const qr = encode(value, { ecc: 'M', border: 0 });
    const q = 4;
    let path = '';
    qr.data.forEach((row, y) => row.forEach((on, x) => on && (path += `M${x + q} ${y + q}h1v1h-1z`)));
    return { d: path, size: qr.size + q * 2 };
  }, [value]);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="block aspect-square w-full rounded-[18px] bg-white">
      <path d={d} fill="#1c1d21" />
    </svg>
  );
}

/**
 * The holder's card QR (or an admin's view of a member's). Anyone who scans it sees the public
 * card at /c/<token> without signing in. "ออก QR ใหม่" voids every earlier copy.
 */
export function CardQrSheet({ memberId, name, open, onClose }: { memberId: string; name: string; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [card, setCard] = useState<CardToken | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setError(null);
    v1<CardToken>('GET', `/members/${encodeURIComponent(memberId)}/card`)
      .then((c) => alive && setCard(c))
      .catch((e) => alive && setError(messageOf(e)));
    return () => {
      alive = false;
    };
  }, [open, memberId, attempt]);

  const url = card ? `${window.location.origin}/c/${card.token}` : '';

  const copy = () =>
    void navigator.clipboard
      ?.writeText(url)
      .then(() => toast('คัดลอกลิงก์บัตรแล้ว'))
      .catch(() => toast(url));

  const rotate = async () => {
    if (!confirm('ออก QR ใหม่?\nQR และลิงก์เดิมทุกชุดจะใช้ไม่ได้ทันที (เช่น ที่เคยส่งหรือพิมพ์ไว้)')) return;
    setBusy(true);
    try {
      setCard(await v1<CardToken>('POST', `/members/${encodeURIComponent(memberId)}/card/rotate`));
      toast('ออก QR ใหม่แล้ว QR เดิมใช้ไม่ได้แล้ว');
    } catch (e) {
      toast(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="QR บัตรสมาชิก">
      <div className="flex flex-col items-center gap-4 pb-2">
        <p className="text-center text-[15px] text-ink-2">
          ให้ผู้อื่นสแกนเพื่อดูบัตรของ <span className="font-semibold text-ink">{name}</span> ได้ทันที ไม่ต้องเข้าสู่ระบบ
        </p>
        <div className="w-full max-w-[300px] rounded-[24px] bg-white p-3 shadow-[inset_0_0_0_1.5px_var(--color-rule-soft)]">
          {card ? (
            <QrCode value={url} label={`QR บัตรสมาชิกของ ${name}`} />
          ) : error ? (
            <div className="grid aspect-square place-items-center p-4">
              <ErrorNote message={error} onRetry={() => setAttempt((n) => n + 1)} />
            </div>
          ) : (
            <div className="grid aspect-square place-items-center">
              <Spinner label="กำลังสร้าง QR" />
            </div>
          )}
        </div>
        <p className="text-center text-[13.5px] text-ink-3">ผู้สแกนเห็นชื่อ ตำแหน่ง รหัสสมาชิก สถานะ และช่องทางติดต่อที่ตั้งให้คนในชมรมเห็น (รวมเบอร์โทร) · เพิ่มความสว่างจอให้สแกนง่ายขึ้น</p>
        <div className="grid w-full grid-cols-2 gap-2">
          <Button icon={<Copy />} disabled={!card} onClick={copy}>
            คัดลอกลิงก์
          </Button>
          <Button icon={<ExternalLink />} disabled={!card} onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}>
            เปิดดูบัตร
          </Button>
        </div>
        <Button variant="ghost" size="sm" icon={<RefreshCw />} busy={busy} disabled={!card} onClick={() => void rotate()}>
          ออก QR ใหม่ (ยกเลิกอันเดิม)
        </Button>
      </div>
    </Sheet>
  );
}
