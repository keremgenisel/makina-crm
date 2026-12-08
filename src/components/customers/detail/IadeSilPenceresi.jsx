import { useState } from "react";
import { Btn, Modal, Icon } from "../../ui";
import { Ipucu } from "../../tasarim";
import { IADE_METIN } from "../../../lib/iade";

// Spec 0171 R8, R19, R25 (AC-6, AC-20, AC-26): iade silme onayı. Geri ödemesi varsa iki seçenek sorulur: "Geri ödemeyi de sil"
// (varsayılan; hareket çöpe gider, bakiye döner) ve "Geri ödemeyi bırak" (hareket kalır, iade bağı düşer, açıklamasına iadenin
// silindiği yazılır). Dönen makina stoktan yeniden düşülür (karar çağıranda, `iadeDonusuGeriAlPlani`).
export const IadeSilPenceresi = ({ geriOdemeSayisi = 0, onOnayla, onClose }) => {
  const [secim, setSecim] = useState("sil");
  return (
    <Modal title="İadeyi sil" onClose={onClose} maxWidth={520}
      footer={<><Btn variant="ghost" onClick={onClose}>Vazgeç</Btn><Btn variant="danger" testId="iade-sil-onayla" onClick={() => onOnayla(secim)}><Icon name="trash" size={14} /> Çöp Kutusuna Taşı</Btn></>}>
      <div data-testid="iade-sil-penceresi" style={{ fontSize: 13 }}>
        <p style={{ margin: "0 0 8px" }}>İade çöp kutusuna gider ve dönen makina stoktan yeniden düşülür.</p>
        {geriOdemeSayisi > 0 && (
          <div role="radiogroup" aria-label={IADE_METIN.silSoru}>
            <p style={{ margin: "0 0 6px", fontWeight: 600 }}>{IADE_METIN.silSoru}</p>
            <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="radio" name="iade-geri-odeme" checked={secim === "sil"} onChange={() => setSecim("sil")} /> {IADE_METIN.silGeriOdemeyiSil}
            </label>
            <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="radio" name="iade-geri-odeme" checked={secim === "birak"} onChange={() => setSecim("birak")} /> {IADE_METIN.silGeriOdemeyiBirak}
            </label>
            <Ipucu>Bırakılan geri ödeme kasada kalır; açıklamasına iadenin silindiği yazılır.</Ipucu>
          </div>
        )}
      </div>
    </Modal>
  );
};
