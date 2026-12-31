"use strict";
const locale = (() => {
  try {
    return localStorage.getItem("lebsa.language");
  } catch {
    return "en";
  }
})();
const messages = {
 "Weight":["Grammage","وزن القماش"],"Print method":["Impression","طريقة الطباعة"],
 "Left sleeve":["Manche G","الكم الأيسر"],"Right sleeve":["Manche D","الكم الأيمن"],"Neck label":["Étiquette","ملصق الرقبة"],
 "Add text or an image":["Ajoutez du texte ou une image","أضف نصًا أو صورة"],
 "Inside collar":["Intérieur du col","داخل الياقة"],
 "Placement diagram · wearer’s side":["Schéma · côté de la personne","رسم توضيحي حسب جهة من يرتدي القطعة"],
 "Image exceeds 12 megapixels":["Image supérieure à 12 mégapixels","الصورة أكبر من 12 ميغابكسل"],
  Home: ["Accueil", "الرئيسية"],
  Shop: ["Boutique", "المتجر"],
  "Design Studio": ["Studio", "الاستوديو"],
  Creators: ["Créateurs", "المبدعون"],
  "Wear your": ["Porte ta", "ارتدِ"],
  vision: ["vision", "رؤيتك"],
  "Design custom streetwear or shop original drops from Tunisian creators.": [
    "Personnalisez vos vêtements ou découvrez les collections de créateurs tunisiens.",
    "صمّم ملابسك أو اكتشف مجموعات المبدعين التونسيين.",
  ],
  "Start designing": ["Créer", "ابدأ التصميم"],
  "Shop drops": ["Collections", "تسوّق"],
  "Trending drops": ["Tendances", "الأكثر رواجًا"],
  "Meet the creators": ["Nos créateurs", "تعرّف على المبدعين"],
  "View all": ["Tout voir", "عرض الكل"],
  All: ["Tout", "الكل"],
  New: ["Nouveau", "جديد"],
  "T-shirts": ["T-shirts", "قمصان"],
  Hoodies: ["Sweats", "هوديز"],
  Hoodie: ["Sweat", "هودي"],
  "Oversized tee": ["T-shirt ample", "قميص واسع"],
  Front: ["Devant", "الأمام"],
  Back: ["Dos", "الخلف"],
  Size: ["Taille", "المقاس"],
  Quantity: ["Quantité", "الكمية"],
  Color: ["Couleur", "اللون"],
  Garment: ["Vêtement", "القطعة"],
  Artwork: ["Motif", "الرسم"],
  "AI artwork": ["Création IA", "تصميم بالذكاء الاصطناعي"],
  "Add text": ["Ajouter du texte", "إضافة نص"],
  "Upload image": ["Importer", "رفع صورة"],
  "Drag artwork to position it": [
    "Déplacez le motif",
    "اسحب الرسم لتغيير موضعه",
  ],
  "Save online": ["Enregistrer en ligne", "حفظ في الحساب"],
  Undo: ["Annuler", "تراجع"],
  Redo: ["Rétablir", "إعادة"],
  "Save draft": ["Brouillon", "حفظ المسودة"],
  Download: ["Télécharger", "تنزيل"],
  "Estimated price": ["Prix estimé", "السعر التقديري"],
  "Preview pricing includes both sides. Delivery adds 8 TND per bag.": [
    "Prix estimé pour les deux faces. Livraison 8 TND par panier.",
    "السعر يشمل الوجهين. التوصيل 8 د.ت للسلة.",
  ],
  "Add to bag": ["Ajouter au panier", "أضف للسلة"],
  "Shopping bag": ["Panier", "السلة"],
  "Review order": ["Vérifier la commande", "مراجعة الطلب"],
  Subtotal: ["Sous-total", "المجموع الفرعي"],
  "Delivery in Tunisia": ["Livraison en Tunisie", "التوصيل في تونس"],
  Total: ["Total", "المجموع"],
  "Your bag is empty.": ["Votre panier est vide.", "السلة فارغة."],
  Wishlist: ["Favoris", "المفضلة"],
  "Find a drop": ["Rechercher", "البحث"],
  Search: ["Recherche", "بحث"],
  Close: ["Fermer", "إغلاق"],
  Center: ["Centrer", "توسيط"],
  Scale: ["Échelle", "الحجم"],
  Rotate: ["Rotation", "التدوير"],
  "Add a text or image layer to the front.": [
    "Ajoutez du texte ou une image devant.",
    "أضف نصًا أو صورة للأمام.",
  ],
  "Add a text or image layer to the back.": [
    "Ajoutez du texte ou une image au dos.",
    "أضف نصًا أو صورة للخلف.",
  ],
  "Sign in to generate": ["Connexion pour générer", "سجّل الدخول للتوليد"],
  "Starter graphics": ["Motifs gratuits", "رسومات جاهزة"],
  "Add to front": ["Ajouter devant", "إضافة للأمام"],
  "Add to back": ["Ajouter au dos", "إضافة للخلف"],
  "Remove white background": ["Retirer le fond blanc", "إزالة الخلفية البيضاء"],
  "Describe your design": ["Décrivez votre motif", "صف تصميمك"],
  "Print style": ["Style d’impression", "نمط الطباعة"],
  Featured: ["Sélection", "مميز"],
  "Price low to high": ["Prix croissant", "الأقل سعرًا"],
  "Price high to low": ["Prix décroissant", "الأعلى سعرًا"],
  "Designed in Tunisia": ["Conçu en Tunisie", "صُمّم في تونس"],
};
function tr(key) {
  const translations = messages[key];
  return (
    (locale === "fr"
      ? translations?.[0]
      : locale === "ar"
        ? translations?.[1]
        : null) || key
  );
}
