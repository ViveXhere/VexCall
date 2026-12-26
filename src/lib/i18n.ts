import type { Language } from '../types';

export interface Translations {
  brand: string;
  navHow: string;
  navSaved: string;
  navMicTest: string;
  startLinkBtn: string;
  heroTitle: string;
  heroSubtitle: string;
  createTab: string;
  joinTab: string;
  businessNameLabel: string;
  businessNamePlaceholder: string;
  linkCodeLabel: string;
  linkCodePlaceholder: string;
  displayNameLabel: string;
  displayNamePlaceholder: string;
  greetingLabel: string;
  greetingPlaceholder: string;
  openRoomBtn: string;
  joinRoomBtn: string;
  previewLabel: string;
  invalidCode: string;
  howTitle: string;
  howStep1Title: string;
  howStep1Desc: string;
  howStep2Title: string;
  howStep2Desc: string;
  howStep3Title: string;
  howStep3Desc: string;
  savedTitle: string;
  savedEmpty: string;
  savedOpen: string;
  savedRemove: string;
  roleHost: string;
  roleGuest: string;
  noSimNote: string;
  backLobby: string;
  online: string;
  onlyYou: string;
  shareBtn: string;
  qrBtn: string;
  callBtn: string;
  endCallBtn: string;
  acceptCall: string;
  declineCall: string;
  muteBtn: string;
  unmuteBtn: string;
  callingStatus: string;
  incomingStatus: string;
  connectingCall: string;
  connectedCall: string;
  micPermissionError: string;
  nobodyToCall: string;
  copyLink: string;
  copied: string;
  sendPlaceholder: string;
  sendBtn: string;
  replyingTo: string;
  cancel: string;
  typingOne: string;
  typingMany: string;
  emptyChatTitle: string;
  emptyChatDesc: string;
  participantsTitle: string;
  youLabel: string;
  editRoom: string;
  saveChanges: string;
  roomTitleLabel: string;
  clearChat: string;
  confirmClear: string;
  shareModalTitle: string;
  shareModalDesc: string;
  downloadQr: string;
  close: string;
  micTestTitle: string;
  micTestDesc: string;
  startMicTest: string;
  stopMicTest: string;
  micWorking: string;
  micBlocked: string;
  reconnecting: string;
  quickReplies: string[];
  switchLang: string;
  downloadName: string;
  waitingForHost: string;
  p2pNotice: string;
}

export const COPY: Record<Language, Translations> = {
  en: {
    brand: 'DirectLine',
    navHow: 'How it works',
    navSaved: 'Saved links',
    navMicTest: 'Mic test',
    startLinkBtn: 'Start a link',
    heroTitle: 'Direct chat and voice calls. No SIM required.',
    heroSubtitle:
      'Create a shareable link or QR code for your business. Customers open it in any browser to message or voice call you live over the internet.',
    createTab: 'Create business link',
    joinTab: 'Join existing link',
    businessNameLabel: 'Business or desk name',
    businessNamePlaceholder: 'e.g. Sharma Print Shop',
    linkCodeLabel: 'Custom link code',
    linkCodePlaceholder: 'sharma-prints',
    displayNameLabel: 'Your display name',
    displayNamePlaceholder: 'e.g. Aman',
    greetingLabel: 'Welcome message (optional)',
    greetingPlaceholder: 'Hi! Send your order details or tap Call to speak directly.',
    openRoomBtn: 'Create & open desk',
    joinRoomBtn: 'Join chat & call',
    previewLabel: 'Shareable link',
    invalidCode: 'Use at least 2 letters or numbers for your link code.',
    howTitle: 'How it works without a phone number',
    howStep1Title: '01. Share your link or QR code',
    howStep1Desc:
      'Put your DirectLine link in your Instagram bio, email signature, website, or print the QR code for your shop counter.',
    howStep2Title: '02. Anyone opens it in a browser',
    howStep2Desc:
      'Customers never need to install an app, share a phone number, or create an account. They just enter a name and start.',
    howStep3Title: '03. Live chat and browser voice call',
    howStep3Desc:
      'Reply instantly in chat or talk over peer-to-peer WebRTC browser audio using Wi-Fi or mobile data.',
    savedTitle: 'Recent links on this device',
    savedEmpty: 'Links you create or visit appear here for quick access.',
    savedOpen: 'Open',
    savedRemove: 'Remove',
    roleHost: 'Owner',
    roleGuest: 'Customer',
    noSimNote:
      'Runs over Wi-Fi or mobile data in the browser. It does not issue a carrier phone number and cannot verify WhatsApp accounts.',
    backLobby: 'All links',
    online: 'online',
    onlyYou: 'Only you in this room right now',
    shareBtn: 'Share link',
    qrBtn: 'QR code',
    callBtn: 'Voice call',
    endCallBtn: 'End call',
    acceptCall: 'Answer',
    declineCall: 'Decline',
    muteBtn: 'Mute',
    unmuteBtn: 'Unmute',
    callingStatus: 'Ringing...',
    incomingStatus: 'Incoming voice call',
    connectingCall: 'Connecting audio...',
    connectedCall: 'Live voice call',
    micPermissionError: 'Microphone access was blocked. Allow microphone permission in your browser to call.',
    nobodyToCall: 'Share this link first — once someone else opens it, you can voice call directly.',
    copyLink: 'Copy link',
    copied: 'Copied',
    sendPlaceholder: 'Type a message...',
    sendBtn: 'Send',
    replyingTo: 'Replying to',
    cancel: 'Cancel',
    typingOne: 'is typing...',
    typingMany: 'are typing...',
    emptyChatTitle: 'Your direct desk is open',
    emptyChatDesc:
      'Share the link or QR code with a customer. As soon as they open it, messages and voice calls appear right here.',
    participantsTitle: 'In this room',
    youLabel: 'You',
    editRoom: 'Edit desk info',
    saveChanges: 'Save',
    roomTitleLabel: 'Desk name',
    clearChat: 'Clear messages',
    confirmClear: 'Clear all messages in this room for everyone?',
    shareModalTitle: 'Share your direct link',
    shareModalDesc: 'Anyone with this link or QR code can open your desk and chat or call with no SIM.',
    downloadQr: 'Download QR',
    close: 'Close',
    micTestTitle: 'Test your microphone',
    micTestDesc: 'Speak into your microphone to confirm browser voice calling will hear you clearly.',
    startMicTest: 'Start mic test',
    stopMicTest: 'Stop test',
    micWorking: 'Microphone is active. Speak to see the input level move.',
    micBlocked: 'Could not access microphone. Please check browser site permissions.',
    reconnecting: 'Reconnecting to chat server...',
    quickReplies: ['Hi, is this available?', 'Please share price details', 'Thank you!'],
    switchLang: 'Hinglish',
    downloadName: 'directline-qr',
    waitingForHost: 'Waiting for the desk owner to open this link. You will connect automatically once they are online.',
    p2pNotice: 'Peer-to-peer mode: keep the owner tab open to receive new messages and voice calls.',
  },
  hi: {
    brand: 'DirectLine',
    navHow: 'Kaise kaam karta hai',
    navSaved: 'Saved links',
    navMicTest: 'Mic test',
    startLinkBtn: 'Link banayein',
    heroTitle: 'Direct chat aur voice call. Bina SIM ke.',
    heroSubtitle:
      'Apne business ke liye ek link ya QR code banayein. Customer kisi bhi browser mein khol kar seedha chat ya voice call kar sakta hai.',
    createTab: 'Business link banayein',
    joinTab: 'Existing link kholein',
    businessNameLabel: 'Business ya shop ka naam',
    businessNamePlaceholder: 'jaise Sharma Print Shop',
    linkCodeLabel: 'Aapka link code',
    linkCodePlaceholder: 'sharma-prints',
    displayNameLabel: 'Aapka naam',
    displayNamePlaceholder: 'jaise Aman',
    greetingLabel: 'Welcome message (optional)',
    greetingPlaceholder: 'Namaste! Order ya sawal ke liye message ya Call dabayein.',
    openRoomBtn: 'Link banayein & kholein',
    joinRoomBtn: 'Chat & call shuru karein',
    previewLabel: 'Share karne ka link',
    invalidCode: 'Link code mein kam se kam 2 letters ya numbers daalein.',
    howTitle: 'Bina phone number kaise kaam karta hai',
    howStep1Title: '01. Link ya QR code share karein',
    howStep1Desc:
      'Apna DirectLine link Instagram bio, email, ya website par lagayein, ya QR code print karke shop par rakhein.',
    howStep2Title: '02. Koi bhi browser mein khol lega',
    howStep2Desc:
      'Customer ko koi app install karne, SIM/number dene ya account banane ki zaroorat nahi. Bas naam likho aur shuru.',
    howStep3Title: '03. Live chat aur browser voice call',
    howStep3Desc:
      'Internet (Wi-Fi ya mobile data) par turant message aur browser-to-browser voice call par baat karein.',
    savedTitle: 'Is device ke recent links',
    savedEmpty: 'Aap jo links banayenge ya kholenge, woh yahan dikhenge.',
    savedOpen: 'Kholein',
    savedRemove: 'Hatayein',
    roleHost: 'Owner',
    roleGuest: 'Customer',
    noSimNote:
      'Yeh Wi-Fi ya mobile data se browser mein chalta hai. Isse koi telecom number nahi milta aur WhatsApp verify nahi hota.',
    backLobby: 'Sab links',
    online: 'online',
    onlyYou: 'Abhi is room mein sirf aap hain',
    shareBtn: 'Share link',
    qrBtn: 'QR code',
    callBtn: 'Voice call',
    endCallBtn: 'Call kaatein',
    acceptCall: 'Uthayein',
    declineCall: 'Cancel',
    muteBtn: 'Mute',
    unmuteBtn: 'Unmute',
    callingStatus: 'Ring ja rahi hai...',
    incomingStatus: 'Voice call aa raha hai',
    connectingCall: 'Audio connect ho raha hai...',
    connectedCall: 'Call connected',
    micPermissionError: 'Microphone permission blocked hai. Call karne ke liye browser mein mic allow karein.',
    nobodyToCall: 'Pehle yeh link kisi ko bhejein — jab woh kholega, tab seedha call kar sakte hain.',
    copyLink: 'Link copy karein',
    copied: 'Copy ho gaya',
    sendPlaceholder: 'Message likhein...',
    sendBtn: 'Bhejein',
    replyingTo: 'Reply kar rahe hain:',
    cancel: 'Cancel',
    typingOne: 'likh raha hai...',
    typingMany: 'likh rahe hain...',
    emptyChatTitle: 'Aapka direct desk tayyar hai',
    emptyChatDesc:
      'Yeh link ya QR code customer ko bhejein. Jaise hi woh kholenge, messages aur voice calls yahan aayenge.',
    participantsTitle: 'Is room mein',
    youLabel: 'Aap',
    editRoom: 'Desk info badlein',
    saveChanges: 'Save',
    roomTitleLabel: 'Desk ka naam',
    clearChat: 'Messages saaf karein',
    confirmClear: 'Kya is room ke sab messages sabke liye hatana chahte hain?',
    shareModalTitle: 'Apna direct link share karein',
    shareModalDesc: 'Jis kisi ke paas yeh link ya QR hoga, woh bina SIM ke chat ya call kar sakega.',
    downloadQr: 'QR download karein',
    close: 'Band karein',
    micTestTitle: 'Apna mic check karein',
    micTestDesc: 'Mic mein bol kar check karein ki browser call par aapki awaaz saaf jayegi.',
    startMicTest: 'Mic test shuru karein',
    stopMicTest: 'Test rokein',
    micWorking: 'Mic chalu hai. Bol kar level bar dekhein.',
    micBlocked: 'Mic access nahi mila. Browser settings mein permission allow karein.',
    reconnecting: 'Chat server se reconnect ho raha hai...',
    quickReplies: ['Namaste, yeh available hai?', 'Price details bhej dijiye', 'Shukriya!'],
    switchLang: 'English',
    downloadName: 'directline-qr',
    waitingForHost: 'Owner abhi offline hai — jaise hi woh yeh link kholenge, aap auto-connect ho jayenge.',
    p2pNotice: 'Peer-to-peer mode: naye messages aur calls receive karne ke liye owner tab open rakhein.',
  },
};
