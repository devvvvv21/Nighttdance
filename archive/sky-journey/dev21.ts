// All on-screen text lives here — edit the strings freely.
export interface SkySection {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  align: 'left' | 'center' | 'right';
  tone: 'day' | 'warm' | 'night';
}

export const SECTIONS: SkySection[] = [
  {
    id: 'day',
    eyebrow: 'अध्याय १ · भोर',
    title: 'ज़रा ठहर के देखो',
    body: `क्षण भर ज़रा ठहर के देखो—
मैं सत्य का दर्पण दिखाने जा रहा हूँ।`,
    align: 'center',
    tone: 'day',
  },
  {
    id: 'golden',
    eyebrow: 'अध्याय २ · सुनहरी बेला',
    title: 'इंक़लाब का ज्वार',
    body: `मिट गई लकीरों को फिर से बनाने,
सत्ताओं के खेल को सबको बताने,
आज़ादी की चिंगारियों को फिर से जगाने,
इंक़लाब के ज्वार को पुनः उठाने जा रहा हूँ,

क्षण भर ज़रा ठहर के देखो—
मैं सत्य का दर्पण दिखाने जा रहा हूँ।`,
    align: 'right',
    tone: 'warm',
  },
  {
    id: 'twilight',
    eyebrow: 'अध्याय ३ · साँझ',
    title: 'पाप का अंत',
    body: `ऋजुता के भाव को सोए से जगाने,
पापियों के पाप को जड़ से मिटाने,
भ्रष्टता के रोग को निर्बल बनाने,
अनाचार के अनुयायियों का तर्पण कराने जा रहा हूँ,

क्षण भर ज़रा ठहर के देखो—
मैं सत्य का दर्पण दिखाने जा रहा हूँ।`,
    align: 'left',
    tone: 'warm',
  },
  {
    id: 'night',
    eyebrow: 'अध्याय ४ · रात',
    title: 'एकता का राग',
    body: `मानवता की राह में दीपक जलाने,
मानव के बीच पनपे शूलों को नसाने,
अलगाव की विषैली अग्नि को बुझाने,
एकता के राग में अब गीत गाने जा रहा हूँ,

क्षण भर ज़रा ठहर के देखो—
मैं सत्य का दर्पण दिखाने जा रहा हूँ।`,
    align: 'right',
    tone: 'night',
  },
  {
    id: 'rain',
    eyebrow: 'अध्याय ५ · वर्षा',
    title: 'सत्य का दर्पण',
    body: `क्षण भर ज़रा ठहर के देखो—
मैं सत्य का दर्पण दिखाने जा रहा हूँ।`,
    align: 'center',
    tone: 'night',
  },
];