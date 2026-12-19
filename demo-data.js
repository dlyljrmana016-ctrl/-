import { defaultHours, currentDutyNight, getNow } from "./common.js";

// بيانات تجريبية وهمية (أسماء وإحداثيات تقريبية) للتجربة فقط قبل ربط Firebase
export function demoPharmacies() {
  const night = currentDutyNight(getNow());

  return [
    { id: "d1", name: "صيدلية تجريبية 1", phone: "0110000001", whatsapp: "963990000001", address: "ساحة الأموي - جرمانا (تجريبي)", lat: 33.4912, lng: 36.3466, mode: "auto", hours: defaultHours("09:00", "22:00") },
    { id: "d2", name: "صيدلية تجريبية 2", phone: "0110000002", address: "الشارع الرئيسي - جرمانا (تجريبي)", lat: 33.4885, lng: 36.3521, mode: "auto", hours: defaultHours("08:00", "23:00") },
    { id: "d3", name: "صيدلية تجريبية 3 (فتح يدوي)", phone: "0110000003", whatsapp: "963990000003", address: "قرب الدوار - جرمانا (تجريبي)", lat: 33.4938, lng: 36.3502, mode: "open", hours: defaultHours("09:00", "20:00") },
    { id: "d4", name: "صيدلية تجريبية 4 (مناوبة الليلة)", phone: "0110000004", whatsapp: "963990000004", address: "حي القريّات - جرمانا (تجريبي)", lat: 33.4869, lng: 36.3449, mode: "duty", dutyNight: night, hours: defaultHours("10:00", "20:00", ["fri"]) },
    { id: "d5", name: "صيدلية تجريبية 5", phone: "0110000005", address: "طريق المطار - جرمانا (تجريبي)", lat: 33.4951, lng: 36.3548, mode: "auto", hours: defaultHours("10:00", "20:00", ["fri"]) },
    { id: "d6", name: "صيدلية تجريبية 6 (إغلاق يدوي)", phone: "0110000006", address: "حي الأصيل - جرمانا (تجريبي)", lat: 33.4902, lng: 36.3419, mode: "closed", hours: defaultHours("09:00", "21:00") },
  ];
}
