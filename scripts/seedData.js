const photo = (id) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1000&h=750&q=75`;

export const ACCOUNTS = {
  admin: { name: "Bechedaw Admin", email: "admin@bechedaw.test" },
  seller: {
    name: "Nusrat Jahan",
    email: "seller@bechedaw.test",
    businessName: "Second Home Store",
    businessDescription:
      "Carefully checked pre-owned electronics, furniture and home goods in Dhaka.",
  },
  buyer: { name: "Tanvir Ahmed", email: "buyer@bechedaw.test" },
};

export const CATEGORIES = [
  ["Electronics", "Phones, laptops, cameras and audio", "1505740420928-5e560c06d30e"],
  ["Furniture", "Sofas, chairs, desks and lighting", "1586023492125-27b2c045efd7"],
  ["Vehicles", "Bicycles, motorbikes and accessories", "1485965120184-e220f721d03e"],
  ["Books", "Novels, textbooks and business reads", "1495446815901-a7297e633e8d"],
  ["Fashion", "Clothes, shoes, bags and watches", "1567401893414-76b7b1e5a7a5"],
  ["Home Appliances", "Fridges, washers and kitchen machines", "1571175443880-49e1d25b2bc5"],
].map(([name, description, image]) => ({ name, description, image: photo(image) }));

const listing = (category, title, price, condition, location, image, description, extra) => ({
  category,
  title,
  price,
  condition,
  location,
  images: [photo(image)],
  description,
  ...extra,
});
const FEATURED = { isFeatured: true };

export const LISTINGS = [
  listing("Electronics", "iPhone X 64GB, Silver", 28000, "used", "Dhanmondi, Dhaka", "1511707171634-5f897ff02aa9", "Used for two years with a case and screen protector. Battery health is 84%. Face ID works perfectly. Comes with a charging cable.", FEATURED),
  listing("Electronics", "iPhone 11 Pro 256GB, Space Grey", 52000, "like-new", "Gulshan, Dhaka", "1592750475338-74b7b21085ab", "Barely used second phone with no scratches. Battery health is 91%. Box and original cable are included.", FEATURED),
  listing("Electronics", "Slim 13 inch laptop, 8GB RAM", 42000, "used", "Uttara, Dhaka", "1496181133206-80ce9b88a853", "Reliable everyday laptop for study and office work. 256GB SSD, about five hours of battery life. Small mark on the lid."),
  listing("Electronics", "MacBook Pro 13 inch, 16GB RAM", 98000, "refurbished", "Banani, Dhaka", "1517336714731-489689fd1ca8", "Professionally refurbished with a new battery and keyboard. 512GB SSD. Clean display with no dead pixels.", FEATURED),
  listing("Electronics", "Wireless over-ear headphones, Black", 6500, "used", "Chawkbazar, Chattogram", "1505740420928-5e560c06d30e", "Comfortable headphones with deep bass and around 20 hours of battery. Ear cushions were replaced recently."),
  listing("Electronics", "Sony mirrorless camera with two lenses", 75000, "like-new", "Mirpur, Dhaka", "1516035069371-29a1b244cc32", "Low shutter count and very clean sensor. Sold with two lenses, a battery and a charger. Great for a first serious camera.", FEATURED),
  listing("Furniture", "Green velvet three-seater sofa", 34000, "used", "Bashundhara, Dhaka", "1555041469-a586c61ea9bc", "Solid wood frame with firm cushions, from a smoke-free home. Selling because we are moving. Pickup van can be arranged.", FEATURED),
  listing("Furniture", "Cream tufted armchair", 9500, "like-new", "Zindabazar, Sylhet", "1567538096630-e0c55bd6374c", "Elegant reading chair with button tufting and turned legs. Used in a guest room only, with no stains or tears."),
  listing("Furniture", "Minimal work desk with drawer base", 12000, "used", "Mohammadpur, Dhaka", "1518455027359-f3f8164ba6bd", "Wide desk that fits a large monitor and paperwork. Light surface marks from normal use. The computer in the photo is not included."),
  listing("Furniture", "Adjustable metal floor lamp", 2800, "used", "Khulshi, Chattogram", "1507473885765-e6ed057f782c", "Heavy, stable base with an adjustable head. Works with standard bulbs. Good for a reading corner or studio."),
  listing("Vehicles", "Single-speed city bicycle", 18500, "used", "Boalia, Rajshahi", "1485965120184-e220f721d03e", "Light steel frame with new tyres and brake pads. Smooth ride for daily commuting. Size fits riders from 5'5\" to 6'0\".", FEATURED),
  listing("Vehicles", "Electric motorbike, low mileage", 385000, "used", "Tejgaon, Dhaka", "1558981403-c5f9899a28bc", "Quiet electric motorbike with papers up to date. Serviced last month. Test rides are welcome with a valid licence."),
  listing("Books", "Startup and business book bundle", 2200, "used", "Farmgate, Dhaka", "1512820790803-83ca734da794", "A stack of popular startup and business titles including Zero to One and The Obstacle Is the Way. Clean pages, some highlighting."),
  listing("Books", "Classic novels, set of nine", 1500, "used", "Sonadanga, Khulna", "1495446815901-a7297e633e8d", "Nine hardback classics with a lovely vintage look. Pages are complete and bindings are tight."),
  listing("Fashion", "Red running shoes, size 42", 4200, "like-new", "Uttara, Dhaka", "1542291026-7eec264c27ff", "Worn twice indoors, wrong size for me. Lightweight with a springy sole. Original laces and no marks.", FEATURED),
  listing("Fashion", "Minimal white wristwatch", 3500, "like-new", "Agrabad, Chattogram", "1523275335684-37898b6baf30", "Clean, simple design with a new battery and an adjustable strap. No scratches on the glass."),
  listing("Fashion", "Black leather biker jacket, M", 7800, "used", "Banani, Dhaka", "1551028719-00167b16eac5", "Soft real leather with working zips and full lining. Naturally worn in and still in great shape."),
  listing("Fashion", "Red structured handbag", 5600, "like-new", "Gulshan, Dhaka", "1584917865442-de89df76afd3", "Firm structured handbag used at two weddings. Dust bag is included and the inside is spotless."),
  listing("Home Appliances", "Retro teal refrigerator", 32000, "used", "Dhanmondi, Dhaka", "1571175443880-49e1d25b2bc5", "Eye-catching retro fridge that cools perfectly. Gas was refilled this year. Quiet and energy friendly.", FEATURED),
  listing("Home Appliances", "Front-load washing machine, 7kg", 26500, "refurbished", "Bashundhara, Dhaka", "1626806787461-102c1bfaaea1", "Refurbished with a new drum belt and pump. Tested on every programme. Three months of seller support."),
  listing("Home Appliances", "Black countertop toaster oven", 4800, "used", "Kotwali, Cumilla", "1574269909862-7e1d70bb8078", "Compact oven for toast, pizza and baking. Heats evenly. The tray and rack are both included.", { status: "pending" }),
];
