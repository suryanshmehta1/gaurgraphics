// Services taken from the New Gaur Graphics visiting card.
// "advance" is the default advance (in rupees) a client must pay before work starts.
// These are PLACEHOLDER amounts: the owner edits them in Admin > Settings.
const services = [
  // Designing
  { slug: 'logo-design', name: 'Logo design', group: 'design', advance: 500, blurb: 'A mark for your shop, brand or firm, delivered ready for print and screen.', kw: ['logo design in Jodhpur', 'logo maker Jodhpur', 'business logo design'] },
  { slug: 'branding', name: 'Branding', group: 'design', advance: 1000, blurb: 'Colours, type and layouts that make everything you print look like one business.', kw: ['branding agency Jodhpur', 'brand identity design Jodhpur'] },
  { slug: 'catalogue-design', name: 'Catalogue design', group: 'design', advance: 800, blurb: 'Product catalogues laid out so customers find the item and the price fast.', kw: ['catalogue design Jodhpur', 'product catalogue designer'] },
  { slug: 'social-media-design', name: 'Social media design', group: 'design', advance: 300, blurb: 'Posts, stories and festival creatives sized for Instagram, Facebook and WhatsApp.', kw: ['social media post design Jodhpur', 'Instagram post designer'] },
  { slug: 'brochure-design', name: 'Brochure design', group: 'design', advance: 600, blurb: 'Folded and flat brochures that explain your work in a few seconds.', kw: ['brochure design Jodhpur', 'brochure designer near me'] },
  { slug: 'label-design', name: 'Label design', group: 'design', advance: 300, blurb: 'Labels for jars, bottles, boxes and bags, designed to fit the pack exactly.', kw: ['label design Jodhpur', 'product label designer'] },
  { slug: 'packaging-design', name: 'Packaging design', group: 'design', advance: 800, blurb: 'Boxes, pouches and sleeves that look good on the shelf and print without surprises.', kw: ['packaging design Jodhpur', 'box packaging designer'] },
  { slug: 'poster-design', name: 'Poster design', group: 'design', advance: 300, blurb: 'Posters for sales, events, coaching classes and shop openings.', kw: ['poster design Jodhpur', 'poster designer near me'] },
  { slug: 'tshirt-design', name: 'T-shirt design', group: 'design', advance: 300, blurb: 'Custom prints for teams, events, shops and gifts.', kw: ['t-shirt design Jodhpur', 'custom t shirt design'] },
  { slug: 'cup-design', name: 'Cup design', group: 'design', advance: 250, blurb: 'Artwork for mugs and printed cups, sized to the wrap.', kw: ['custom mug design Jodhpur', 'cup printing design'] },
  { slug: 'name-plate-design', name: 'Name plate design', group: 'design', advance: 250, blurb: 'House, office and desk name plates with clean lettering.', kw: ['name plate design Jodhpur', 'office name plate'] },
  { slug: 'photo-design', name: 'Photo design', group: 'design', advance: 200, blurb: 'Photo editing, collages and layouts for prints, frames and albums.', kw: ['photo editing Jodhpur', 'photo collage design'] },
  // Printing
  { slug: 'wedding-card-printing', name: 'Wedding card printing', group: 'print', advance: 1000, blurb: 'Wedding and function invitations, from simple cards to multi-page sets.', kw: ['wedding card printing Jodhpur', 'shadi card printing Jodhpur', 'invitation card printing'] },
  { slug: 'flex-printing', name: 'Flex printing', group: 'print', advance: 500, blurb: 'Large flex banners and hoardings for shops, events and campaigns.', kw: ['flex printing Jodhpur', 'flex banner printing Jodhpur', 'banner printing near me'] },
  { slug: 'visiting-card-printing', name: 'Visiting card printing', group: 'print', advance: 200, blurb: 'Business cards in matte, gloss and thick stock, printed in small and large runs.', kw: ['visiting card printing Jodhpur', 'business card printing Jodhpur', 'visiting card design near me'] },
  { slug: 'product-label-printing', name: 'Product label printing', group: 'print', advance: 300, blurb: 'Sticker labels for products, cut to shape and ready to apply.', kw: ['product label printing Jodhpur', 'sticker label printing'] },
  { slug: 'id-card-printing', name: 'ID card printing', group: 'print', advance: 300, blurb: 'ID cards for schools, offices and events, with lanyards if you need them.', kw: ['ID card printing Jodhpur', 'PVC ID card printing', 'school ID card printing'] },
  { slug: 'vinyl-printing', name: 'Vinyl printing', group: 'print', advance: 400, blurb: 'Vinyl stickers and wall or glass graphics in any size.', kw: ['vinyl printing Jodhpur', 'vinyl sticker printing', 'vinayl print Jodhpur'] },
  { slug: 'led-board', name: 'LED board', group: 'print', advance: 1000, blurb: 'Lit shop signs and display boards, made to your size.', kw: ['LED board Jodhpur', 'LED sign board Jodhpur', 'shop sign board'] },
  { slug: 'letterhead-printing', name: 'Letterhead printing', group: 'print', advance: 300, blurb: 'Letterheads and stationery that match your logo and colours.', kw: ['letterhead printing Jodhpur', 'office stationery printing'] },
  { slug: 'bill-book-printing', name: 'Bill book printing', group: 'print', advance: 400, blurb: 'Numbered bill, invoice and receipt books, with carbon or duplicate copies.', kw: ['bill book printing Jodhpur', 'invoice book printing', 'receipt book printing'] },
  { slug: 'label-printing', name: 'Label printing', group: 'print', advance: 250, blurb: 'Roll and sheet labels in bulk, in any shape.', kw: ['label printing Jodhpur', 'sticker printing Jodhpur'] },
  { slug: 'customized-gifts', name: 'Customised gifts', group: 'print', advance: 300, blurb: 'Mugs, keychains, cushions and more, printed with a name, photo or logo.', kw: ['customized gifts Jodhpur', 'personalised gifts Jodhpur', 'photo gift printing'] },
  { slug: 'photo-frame', name: 'Photo frames', group: 'print', upload: 'photo', advance: 250, blurb: 'Framed photos and portraits, finished and ready to hang.', kw: ['photo frame Jodhpur', 'photo framing near me'] },
  { slug: 'banner-printing', name: 'Banner printing', group: 'print', advance: 500, blurb: 'Event, shop and festival banners, printed and finished with eyelets.', kw: ['banner printing Jodhpur', 'banner printing near me'] }
];

const shop = {
  name: 'New Gaur Graphics',
  owner: 'Sunil Gaur',
  phone: '+919660590284',
  phoneDisplay: '+91 96605 90284',
  email: 'gaurgraphics01@gmail.com',
  address: 'Opp. Pal Balaji Temple, Jodhpur, Rajasthan',
  city: 'Jodhpur'
};

module.exports = { services, shop };
