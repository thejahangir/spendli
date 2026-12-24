import type { AppTabId } from "@/components/tabs/home-tab";

/** Who is behind Spendli. Everything shown to people about this is kept here. */
export const ABOUT = {
  company: "Spendli",
  credit: "Designed & Developed by Jahangir A",
  year: 2026,
  // The same as in package.json
  version: "0.1.0",
  /** The only way to reach us */
  email: "spendli.madeinindia@gmail.com",
};

/** Opens the mail app of the phone with a new email to us */
export function emailUs(subject: string, body = "") {
  const link = `mailto:${ABOUT.email}?subject=${encodeURIComponent(subject)}`;
  return body ? `${link}&body=${encodeURIComponent(body)}` : link;
}

/** The day the Privacy Policy or Terms of Use last changed */
export const POLICY_DATE = "24 December 2026";

export interface TextPart {
  title: string;
  text: string[];
}

export type QuestionGroup =
  "Money" | "Family" | "Bills & Alerts" | "My Account";

export const QUESTION_GROUPS: QuestionGroup[] = [
  "Money",
  "Family",
  "Bills & Alerts",
  "My Account",
];

export interface Question extends TextPart {
  group: QuestionGroup;
  /** Other words people may search with */
  words?: string;
  /** The page where they can do it */
  open?: { tab: AppTabId; label: string };
}

export const QUESTIONS: Question[] = [
  {
    group: "Money",
    title: "I added a wrong spend. How do I fix it?",
    text: [
      "Open Month Wise Summary, choose the month, and tap the spend. You can change or delete the ones you added. Your cash or bank balance is corrected too.",
    ],
    words: "mistake edit change delete remove correct",
    open: { tab: "reports", label: "Open Month Wise Summary" },
  },
  {
    group: "Money",
    title: "What is Private Pocket?",
    text: [
      "It is for spends you want to keep to yourself, like a gift. On Add Spend, open More Details and choose Private Pocket. Your family does not see that spend or its bill photo, and gets no alert. The cash or bank balance of the family still goes down.",
    ],
    words: "secret hide hidden",
    open: { tab: "add", label: "Open Add Spend" },
  },
  {
    group: "Money",
    title: "Can Spendli see or move my bank money?",
    text: [
      "No. Spendli is not joined to your bank. The cash and bank amounts are only what your family types in and the spends you add.",
    ],
    words: "upi account safe balance cash",
  },
  {
    group: "Money",
    title: "How do I set a budget?",
    text: [
      "Open Monthly Budgets and tap New Budget. Pick a name like Groceries and how much you want to spend each month. Spendli tells you when it is almost used up.",
    ],
    words: "limit savings goal",
    open: { tab: "jars", label: "Open Monthly Budgets" },
  },
  {
    group: "Money",
    title: "How do I add a UPI payment quickly?",
    text: [
      "On Android, install Spendli first. After you pay, tap Share in the payment app and choose Spendli. The details are filled in, and you check them and tap Save.",
      "On iPhone, take a screenshot, open Add Spend, tap Snap a Bill and choose the picture.",
    ],
    words: "google pay gpay phonepe paytm screenshot share bhim",
    open: { tab: "add", label: "Open Add Spend" },
  },
  {
    group: "Money",
    title: "Can I get a copy of our spends?",
    text: [
      "Yes. Open Month Wise Summary, choose a month, and download the file. It opens in Excel.",
    ],
    words: "download export excel backup save",
    open: { tab: "reports", label: "Open Month Wise Summary" },
  },
  {
    group: "Money",
    title: "How do I note money I gave or took?",
    text: [
      "Open Udhaar and tap Add. Choose if you gave money, got money, or took things from a shop to pay later. Add part payments as they come, and Spendli shows what is left.",
      "Everyone in your family sees this page. The other person sees nothing, unless you send them a reminder on WhatsApp.",
    ],
    words: "udhaar udhar loan lend borrow khata credit shop debt owe return",
    open: { tab: "udhaar", label: "Open Udhaar" },
  },
  {
    group: "Family",
    title: "How do I reply to a spend?",
    text: [
      "Tap a spend that someone else added on Home or in Month Wise Summary. You can send a heart, say thank you, or ask what it was for. They get an alert and can answer. Tap a button again to take it back.",
    ],
    words: "heart like thanks comment ask question",
    open: { tab: "home", label: "Open Home" },
  },
  {
    group: "Family",
    title: "How do I add my family?",
    text: [
      "Open Family and tap Invite. Send them the link or the family code on WhatsApp. They make their own account and ask to join. Then a family head taps Allow.",
    ],
    words: "invite join member code husband wife parents",
    open: { tab: "family", label: "Open Family" },
  },
  {
    group: "Family",
    title: "Who can see my spends?",
    text: [
      "Only the people in your family on Spendli. When someone asks to join, a family head has to say yes first.",
      "Spends you mark as Private Pocket are seen only by you.",
    ],
    words: "privacy safe hide private",
  },
  {
    group: "Family",
    title: "What can a family head do?",
    text: [
      "Let new people in, remove someone, and change the family code. Whoever started the family is a family head, and can make others family head too.",
    ],
    words: "admin owner remove member",
    open: { tab: "family", label: "Open Family" },
  },
  {
    group: "Family",
    title: "What happens if I leave the family?",
    text: [
      "The shared spends you added stay with the family. Your private spends stay hidden. To come back, you need the family code and a yes from a family head.",
    ],
    words: "exit quit",
    open: { tab: "family", label: "Open Family" },
  },
  {
    group: "Bills & Alerts",
    title: "What do the buttons on an alert do?",
    text: [
      "Paid marks the bill as paid and adds it as a spend from your bank, with the amount on the button. If it is wrong, tap Undo on the next alert. Remind me tomorrow brings the alert back the next morning.",
      "iPhones do not show these buttons. Tap the alert and the right page opens.",
    ],
    words: "already paid remind tomorrow later snooze notification",
    open: { tab: "forecast", label: "Open Upcoming Bills" },
  },
  {
    group: "Family",
    title: "How do we talk about big spends first?",
    text: [
      "Open Family and turn on Ask before a big spend. Choose the amount, like 5,000. In Add Spend, tap Ask family and write what you want to buy.",
      "The others answer Yes or Let's talk. It only helps you talk. Anyone can still add any spend.",
    ],
    words: "permission approve limit allow expensive",
    open: { tab: "family", label: "Open Family" },
  },
  {
    group: "Bills & Alerts",
    title: "How do I stop alerts?",
    text: [
      "Open My Profile and look for Alerts. Turn them off on this phone, or choose only the kinds you want.",
    ],
    words: "notification mute off sound",
    open: { tab: "profile", label: "Open My Profile" },
  },
  {
    group: "Bills & Alerts",
    title: "Why am I not getting alerts?",
    text: [
      "Open My Profile, check that alerts are on for this phone, and tap Send a test alert. It tells you what is wrong. Also check that your phone allows alerts from Spendli.",
      "On an iPhone, add Spendli to the Home Screen first.",
    ],
    words: "notification missing not working",
    open: { tab: "profile", label: "Open My Profile" },
  },
  {
    group: "Bills & Alerts",
    title: "Does Spendli pay my bills?",
    text: [
      "No. It reminds you when a bill is due. You pay it the way you always do, then tap Pay in Spendli to note it. It shows up again on the next date.",
    ],
    words: "electricity rent payment reminder",
    open: { tab: "forecast", label: "Open Upcoming Bills" },
  },
  {
    group: "Bills & Alerts",
    title: "How do I take off days my helper was absent?",
    text: [
      "Open Monthly Payments and tap Absent today, or pick another day. Spendli takes those days off the pay.",
    ],
    words: "maid cook driver milkman salary leave holiday",
    open: { tab: "vendors", label: "Open Monthly Payments" },
  },
  {
    group: "My Account",
    title: "Can I use Spendli on two phones?",
    text: [
      "Yes. Log in the same way on both. If you change your password, your other phones are logged out.",
    ],
    words: "device tablet computer laptop login",
  },
  {
    group: "My Account",
    title: "How do I log in with Google?",
    text: [
      "Tap Continue with Google and pick your account. The first time, Spendli also asks for your WhatsApp number.",
      "Had an account with the same email before? Google opens that one. If Google does not open, open Spendli in Chrome or Safari.",
    ],
    words: "gmail sign up register create account password",
  },
  {
    group: "My Account",
    title: "I forgot my password. What do I do?",
    text: [
      "If you use Continue with Google, you have no Spendli password. Just tap that button again.",
      "On the Log In page, tap Forgot password? and enter your email. Open the link we send you on the same phone, and choose a new password.",
    ],
    words: "reset login cannot",
  },
  {
    group: "My Account",
    title: "Does it work without internet?",
    text: [
      "You can still add a spend. It is kept on your phone, and saved by itself when the internet is back and Spendli is open. Until then your family does not see it. Ticks in Shopping List are kept in the same way.",
      "You need internet for everything else, like reading a bill photo or seeing what your family added. Open Spendli with internet a few times first, so your phone can keep the app.",
    ],
    words: "offline network waiting signal",
    open: { tab: "add", label: "Open Add Spend" },
  },
  {
    group: "My Account",
    title: "How do I delete my account?",
    text: [
      "Open My Profile and tap Delete my account at the bottom. Spendli tells you what will go, and offers you a copy first.",
    ],
    words: "remove close erase data",
    open: { tab: "profile", label: "Open My Profile" },
  },
];

/** The newest first. Add to the top when something changes. */
export const WHATS_NEW: { date: string; title: string; text: string }[] = [
  {
    date: "24 December 2026",
    title: "Continue with Google",
    text: "Create an account or log in with one tap. There is no new password to remember.",
  },
  {
    date: "24 December 2026",
    title: "Add a spend without internet",
    text: "It is kept on your phone, and saved by itself when the internet is back and Spendli is open.",
  },
  {
    date: "24 December 2026",
    title: "Udhaar",
    text: "Note the money you gave or took, and what you have to pay a shop. Spendli shows what is left and helps you send a kind reminder.",
  },
  {
    date: "17 December 2026",
    title: "More room on your phone",
    text: "The top bar slides away while you scroll down. Scroll up a little and it comes back.",
  },
  {
    date: "17 December 2026",
    title: "Keep your amounts private",
    text: "The eye is now beside the big amount on Home. In My Profile, turn on Always start hidden to keep amounts hidden each time you open Spendli.",
  },
  {
    date: "17 December 2026",
    title: "A simpler Home page",
    text: "Home is shorter now. It shows the one thing to do next, big picture buttons, and only the latest spends. Tap See all to open the whole month in Month Wise Summary.",
  },
  {
    date: "16 December 2026",
    title: "Amounts that are easy to read",
    text: "Commas come by themselves while you type, and bigger amounts are also shown in words. So an extra zero is easy to spot.",
  },
  {
    date: "16 December 2026",
    title: "Ask before a big spend",
    text: "Ask your family before you buy something big. They answer Yes or Let's talk. Turn it on in the Family page.",
  },
  {
    date: "16 December 2026",
    title: "Hide your amounts",
    text: "Tap the eye beside the big amount on Home when others can see your phone. Tap Show on any page to see the amounts again.",
  },
  {
    date: "16 December 2026",
    title: "Your month as a calendar",
    text: "In Month Wise Summary, see which days cost the most. Tap a day to see its spends.",
  },
  {
    date: "16 December 2026",
    title: "The Back button works",
    text: "It closes what is open, or takes you to the page before, and no longer leaves Spendli.",
  },
  {
    date: "16 December 2026",
    title: "Get the app from your phone browser",
    text: "Open Spendli in your phone browser and it helps you put the app on your home screen.",
  },
  {
    date: "16 December 2026",
    title: "Say thank you for a spend",
    text: "Send a heart or a thank you, or ask what it was for. Tap any spend your family added.",
  },
  {
    date: "16 December 2026",
    title: "Share a payment to Spendli",
    text: "On Android, share the picture of a UPI payment and the spend is filled in for you.",
  },
  {
    date: "16 December 2026",
    title: "Buttons on alerts",
    text: "Mark a bill as paid or ask for a reminder tomorrow, without opening Spendli.",
  },
  {
    date: "16 December 2026",
    title: "Shortcuts on the app icon",
    text: "Press and hold the Spendli icon to add a spend, snap a bill or see your list.",
  },
  {
    date: "16 December 2026",
    title: "A new opening screen",
    text: "On phones, the Spendli house draws itself while the app opens.",
  },
  {
    date: "16 December 2026",
    title: "Pages slide in smoothly",
    text: "Moving around the app now feels softer and quicker to follow.",
  },
  {
    date: "16 December 2026",
    title: "Help is easier to find",
    text: "Search common questions here, or write to us with one tap.",
  },
  {
    date: "16 December 2026",
    title: "Neater buttons",
    text: "The main buttons are smaller, slimmer and the same on every page.",
  },
  {
    date: "16 December 2026",
    title: "Ask Spendli can do more",
    text: "Tell it to add a spend or set a budget, and ask in your own language.",
  },
  {
    date: "16 December 2026",
    title: "Bills come back by themselves",
    text: "Add a bill once. After you pay it, it shows up on the next date.",
  },
  {
    date: "16 December 2026",
    title: "See a whole year together",
    text: "Month Wise Summary shows the year's total and your highest month.",
  },
  {
    date: "13 December 2026",
    title: "Spendli is here",
    text: "The first version, with spends, budgets and lists for the family.",
  },
];

/** The main points, shown above the full text */
export const PRIVACY_BRIEF = [
  "Only your family sees what you add. Private Pocket is only for you.",
  "We do not sell your data, and we do not show ads.",
  "Bill photos and some questions go to an AI service to be read.",
  "You can download a copy or delete your account at any time.",
];

export const TERMS_BRIEF = [
  "Spendli keeps records. It is not a bank and does not pay your bills.",
  "AI answers and alerts can be wrong or late, so please check before you pay.",
  "Keep your password to yourself, and invite only people you trust.",
];

export const PRIVACY: TextPart[] = [
  {
    title: "What we keep",
    text: [
      "Your name, email, WhatsApp number and photo.",
      "What you and your family add: spends, replies to spends, budgets, bills, helper records, lists, prices and bill photos.",
      "What you write in Udhaar: names of people and shops, their phone number if you add it, amounts, dates and notes. Your whole family can see it.",
      "How you use Spendli: which pages you open and for how long, your country, the kind of phone and browser, and errors that happen.",
    ],
  },
  {
    title: "Who can see it",
    text: [
      "Only the people in your family on Spendli. Private Pocket spends and their bill photos are shown only to you.",
      "The Spendli team has an admin page to help people and make the app better. It shows your name, email, family name and how you use Spendli. It does not show your spends, budgets, bills, photos or WhatsApp number.",
      "Anyone who has the exact web link to your profile photo can open that photo.",
    ],
  },
  {
    title: "Smart features",
    text: [
      "When you take a photo of a bill or a list, or share a picture of a payment, it is sent to an AI service, such as Google's, to be read.",
      "Some questions to Ask Spendli are also sent there, with first names, budget names and the family totals needed to answer. So are weekly totals for the Sunday summary, and saved prices for price tips. Private Pocket spends are left out.",
      "If you speak instead of typing, your phone or browser turns your voice into words.",
    ],
  },
  {
    title: "Other services that help us",
    text: [
      "If you use Continue with Google, Google tells us your name, email and photo. It does not see what you add to Spendli.",
      "Supabase keeps your data and bill photos. Vercel runs the app and counts page visits. Alerts come through the alert service of your phone or browser.",
      "Their computers may be outside India.",
    ],
  },
  {
    title: "What stays on your phone",
    text: [
      "Your language, light or dark look, small choices like these, and the name and email of who logged in last. Tap Not you? on the Log In page to clear the name and email.",
      "So that you can add a spend without internet, your phone also keeps your name, your family's budgets and balance, and the latest spends. They are cleared when you log out.",
      "Spends that wait for the internet, with their bill photos, stay on your phone until they are saved or you remove them.",
    ],
  },
  {
    title: "Our promise",
    text: ["We do not sell your data, and we do not show ads."],
  },
  {
    title: "How long we keep it",
    text: [
      "Until you delete it, or delete your account. Bill photos are kept until you delete your account. Safety copies may take a little longer to go.",
      "How you use Spendli and errors are kept for about 13 months.",
    ],
  },
  {
    title: "Your choices",
    text: [
      "Correct your details in My Profile. Download your family's spends in Month Wise Summary. Delete your account and what you added in My Profile.",
      "For anything else about your data, write to us.",
    ],
  },
  {
    title: "Children",
    text: [
      "Anyone under 18 should use Spendli only when a parent or guardian agrees.",
    ],
  },
];

export const TERMS: TextPart[] = [
  {
    title: "What Spendli is",
    text: [
      "Spendli helps you keep records. It is not a bank, it never moves your money, and it does not pay your bills. It does not give financial advice.",
    ],
  },
  {
    title: "Please check the numbers",
    text: [
      "AI answers and photo readings can be wrong. Alerts can be late or not arrive. Please check the amount and date yourself before you pay.",
    ],
  },
  {
    title: "Your account",
    text: [
      "Keep your password to yourself. Invite only people you trust, because they will see your family's spends.",
    ],
  },
  {
    title: "Fair use",
    text: [
      "Add only what is yours to add. Do not try to break Spendli, or look at another family's records.",
    ],
  },
  {
    title: "Changes",
    text: [
      "We may improve, change or stop parts of Spendli. When these terms or the Privacy Policy change, the date at the top changes too.",
    ],
  },
];

export const CREDITS: TextPart[] = [
  {
    title: "Photos",
    text: [
      "The photos on the Log In page are free to use (CC0). They are by Direct Media, Lukas Budimaier and Artsy Crafty on StockSnap, and from rawpixel.",
    ],
  },
  {
    title: "Software",
    text: [
      "Spendli is built with free and open software, such as Next.js, React, Tailwind CSS, Radix UI, Lucide icons and Supabase. Thank you to the people who make them.",
    ],
  },
];
