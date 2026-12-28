// The order of the lines is shared with the five regions on the cut card.
// Personal notes are never interpolated into the translated instructions.
// Written for any barber, whatever their training: whole sentences, everyday
// words, and what not to do. No names of techniques such as taper or fade.
const copy = {
  en: {
    parts: ['Top', 'Sides', 'How close', 'Front', 'Back of neck'],
    top: {
      keep: 'Do not cut the hair on top. Leave it as long as it is now.',
      trim: 'Cut only the tips of the hair on top. Do not make it short.',
      short: 'Cut all the hair on top short. Cut a little first and show me the length.',
    },
    sides: {
      natural:
        'Keep the sides one even length, not shorter near the bottom. Only tidy a little around the ears.',
      low: 'Cut the hair short only near the ears. From one finger above the ear, slowly leave it longer. Do not cut short above that.',
      mid: 'Cut the hair short from the ears to halfway up the head. Above that, slowly leave it longer.',
      high: 'Cut both sides short until very high up. Keep only the hair on top longer.',
    },
    skin: {
      true: 'Near the ears and neck, you can cut so close that the skin shows. Show me the shortest part first.',
      false: 'Do not use the zero machine or a razor. The skin of the head should not show.',
    },
    fringe: {
      keep: 'Do not cut the front hair. Leave it as long as it is now.',
      trim: 'Cut only the tips of the front hair. Comb it down and show me before you cut.',
      off: 'Comb the front hair up, away from the forehead. It should not fall on the face. Ask me before you cut it.',
    },
    neck: {
      natural:
        'At the back of the neck, follow the line where the hair grows. Do not make a sharp line.',
      round: 'At the back of the neck, make the bottom line curved. No sharp corners.',
      square: 'At the back of the neck, make the bottom line straight, with a corner on each side.',
    },
    checks: [
      'Are the sides short enough, or should I go shorter?',
      'Before I trim the front, can you show me where it should end?',
      'Can you check the neckline and the finished cut in the mirror?',
    ],
  },
  hi: {
    parts: ['ऊपर', 'दोनों तरफ़', 'कितना छोटा', 'आगे', 'गर्दन के पीछे'],
    top: {
      keep: 'ऊपर के बाल मत काटिए। जितने लंबे अभी हैं, उतने ही रहने दीजिए।',
      trim: 'ऊपर के बालों की सिर्फ़ नोक काटिए। बाल छोटे मत कीजिए।',
      short: 'ऊपर के सारे बाल छोटे कीजिए। पहले थोड़ा सा काटकर मुझे लंबाई दिखाइए।',
    },
    sides: {
      natural:
        'दोनों तरफ़ के बाल एक जैसे रखिए, नीचे से ज़्यादा छोटे मत कीजिए। कानों के पास सिर्फ़ थोड़ा ठीक कीजिए।',
      low: 'सिर्फ़ कानों के पास बाल छोटे कीजिए। कान से एक उँगली ऊपर से बाल धीरे-धीरे लंबे छोड़िए। उससे ऊपर छोटे मत कीजिए।',
      mid: 'कानों से लेकर सिर की आधी ऊँचाई तक बाल छोटे कीजिए। उसके ऊपर बाल धीरे-धीरे लंबे छोड़िए।',
      high: 'दोनों तरफ़ बाल काफ़ी ऊपर तक छोटे कीजिए। सिर्फ़ सिर के ऊपर के बाल लंबे रखिए।',
    },
    skin: {
      true: 'कान और गर्दन के पास बाल इतने छोटे कर सकते हैं कि त्वचा दिखे। सबसे छोटा हिस्सा पहले मुझे दिखाइए।',
      false: 'ज़ीरो मशीन या उस्तरा मत लगाइए। सिर की त्वचा नहीं दिखनी चाहिए।',
    },
    fringe: {
      keep: 'आगे के बाल मत काटिए। जितने लंबे अभी हैं, उतने ही रहने दीजिए।',
      trim: 'आगे के बालों की सिर्फ़ नोक काटिए। काटने से पहले नीचे कंघी करके मुझे दिखाइए।',
      off: 'आगे के बाल माथे से ऊपर की तरफ़ कंघी कीजिए। बाल चेहरे पर नहीं आने चाहिए। इन्हें काटने से पहले मुझसे पूछिए।',
    },
    neck: {
      natural: 'गर्दन के पीछे जहाँ तक बाल अपने आप उगते हैं, वही लाइन रखिए। तेज़ सीधी लाइन मत बनाइए।',
      round: 'गर्दन के पीछे नीचे की लाइन गोल बनाइए। नुकीले कोने मत रखिए।',
      square: 'गर्दन के पीछे नीचे की लाइन सीधी बनाइए। दोनों तरफ़ एक-एक कोना रखिए।',
    },
    checks: [
      'दोनों तरफ़ इतनी लंबाई ठीक है या और छोटा करूँ?',
      'आगे के बाल काटने से पहले दिखा देंगे कि कितने लंबे रखने हैं?',
      'शीशे में गर्दन की लाइन और पूरा कट देख लेंगे?',
    ],
  },
  kn: {
    parts: ['ಮೇಲೆ', 'ಎರಡೂ ಬದಿ', 'ಎಷ್ಟು ಚಿಕ್ಕದು', 'ಮುಂದೆ', 'ಕತ್ತಿನ ಹಿಂದೆ'],
    top: {
      keep: 'ಮೇಲಿನ ಕೂದಲು ಕತ್ತರಿಸಬೇಡಿ. ಈಗ ಎಷ್ಟು ಉದ್ದ ಇದೆಯೋ ಅಷ್ಟೇ ಇರಲಿ.',
      trim: 'ಮೇಲಿನ ಕೂದಲಿನ ತುದಿ ಮಾತ್ರ ಕತ್ತರಿಸಿ. ಕೂದಲು ಚಿಕ್ಕದು ಮಾಡಬೇಡಿ.',
      short: 'ಮೇಲಿನ ಎಲ್ಲಾ ಕೂದಲನ್ನು ಚಿಕ್ಕದಾಗಿ ಕತ್ತರಿಸಿ. ಮೊದಲು ಸ್ವಲ್ಪ ಕತ್ತರಿಸಿ ಉದ್ದ ತೋರಿಸಿ.',
    },
    sides: {
      natural:
        'ಎರಡೂ ಬದಿಯ ಕೂದಲು ಒಂದೇ ಸಮ ಇರಲಿ, ಕೆಳಗೆ ಹೆಚ್ಚು ಚಿಕ್ಕದು ಮಾಡಬೇಡಿ. ಕಿವಿಯ ಹತ್ತಿರ ಸ್ವಲ್ಪ ಮಾತ್ರ ಸರಿ ಮಾಡಿ.',
      low: 'ಕಿವಿಯ ಹತ್ತಿರ ಮಾತ್ರ ಕೂದಲು ಚಿಕ್ಕದು ಮಾಡಿ. ಕಿವಿಯಿಂದ ಒಂದು ಬೆರಳು ಮೇಲಿನಿಂದ ನಿಧಾನವಾಗಿ ಉದ್ದ ಬಿಡಿ. ಅದಕ್ಕಿಂತ ಮೇಲೆ ಚಿಕ್ಕದು ಮಾಡಬೇಡಿ.',
      mid: 'ಕಿವಿಯಿಂದ ತಲೆಯ ಅರ್ಧ ಎತ್ತರದವರೆಗೆ ಕೂದಲು ಚಿಕ್ಕದು ಮಾಡಿ. ಅದರ ಮೇಲೆ ನಿಧಾನವಾಗಿ ಉದ್ದ ಬಿಡಿ.',
      high: 'ಎರಡೂ ಬದಿಯಲ್ಲಿ ತುಂಬಾ ಮೇಲಿನವರೆಗೆ ಕೂದಲು ಚಿಕ್ಕದು ಮಾಡಿ. ತಲೆಯ ಮೇಲಿನ ಕೂದಲು ಮಾತ್ರ ಉದ್ದ ಇರಲಿ.',
    },
    skin: {
      true: 'ಕಿವಿ ಮತ್ತು ಕತ್ತಿನ ಹತ್ತಿರ ಚರ್ಮ ಕಾಣುವಷ್ಟು ಚಿಕ್ಕದು ಮಾಡಬಹುದು. ತುಂಬಾ ಚಿಕ್ಕ ಭಾಗವನ್ನು ಮೊದಲು ನನಗೆ ತೋರಿಸಿ.',
      false: 'ಜೀರೋ ಮೆಷಿನ್ ಅಥವಾ ರೇಜರ್ ಬಳಸಬೇಡಿ. ತಲೆಯ ಚರ್ಮ ಕಾಣಬಾರದು.',
    },
    fringe: {
      keep: 'ಮುಂದಿನ ಕೂದಲು ಕತ್ತರಿಸಬೇಡಿ. ಈಗ ಎಷ್ಟು ಉದ್ದ ಇದೆಯೋ ಅಷ್ಟೇ ಇರಲಿ.',
      trim: 'ಮುಂದಿನ ಕೂದಲಿನ ತುದಿ ಮಾತ್ರ ಕತ್ತರಿಸಿ. ಕತ್ತರಿಸುವ ಮೊದಲು ಕೆಳಗೆ ಬಾಚಿ ನನಗೆ ತೋರಿಸಿ.',
      off: 'ಮುಂದಿನ ಕೂದಲನ್ನು ಹಣೆಯಿಂದ ಮೇಲಕ್ಕೆ ಬಾಚಿ. ಮುಖದ ಮೇಲೆ ಬೀಳಬಾರದು. ಕತ್ತರಿಸುವ ಮೊದಲು ನನ್ನನ್ನು ಕೇಳಿ.',
    },
    neck: {
      natural: 'ಕತ್ತಿನ ಹಿಂದೆ ಕೂದಲು ಬೆಳೆಯುವ ಗೆರೆಯನ್ನೇ ಇಡಿ. ಚೂಪಾದ ನೇರ ಗೆರೆ ಮಾಡಬೇಡಿ.',
      round: 'ಕತ್ತಿನ ಹಿಂದೆ ಕೆಳಗಿನ ಗೆರೆಯನ್ನು ದುಂಡಗೆ ಮಾಡಿ. ಚೂಪಾದ ಮೂಲೆ ಬೇಡ.',
      square: 'ಕತ್ತಿನ ಹಿಂದೆ ಕೆಳಗಿನ ಗೆರೆಯನ್ನು ನೇರವಾಗಿ ಮಾಡಿ. ಎರಡೂ ಬದಿಯಲ್ಲಿ ಒಂದೊಂದು ಮೂಲೆ ಇರಲಿ.',
    },
    checks: [
      'ಎರಡೂ ಬದಿಗಳಲ್ಲಿ ಇಷ್ಟು ಸಾಕಾ ಅಥವಾ ಇನ್ನೂ ಚಿಕ್ಕದಾಗಿ ಕತ್ತರಿಸಬೇಕಾ?',
      'ಮುಂದಿನ ಕೂದಲು ಕತ್ತರಿಸೋ ಮೊದಲು ಎಷ್ಟು ಉದ್ದ ಇರಬೇಕು ಅಂತ ತೋರಿಸ್ತೀರಾ?',
      'ಕನ್ನಡಿಯಲ್ಲಿ ಕತ್ತಿನ ಗೆರೆ ಮತ್ತು ಒಟ್ಟು ಹೇರ್‌ಕಟ್ ಒಮ್ಮೆ ನೋಡ್ತೀರಾ?',
    ],
  },
  ta: {
    parts: ['மேலே', 'இரண்டு பக்கமும்', 'எவ்வளவு குட்டை', 'முன்பக்கம்', 'கழுத்தின் பின்புறம்'],
    top: {
      keep: 'மேலே உள்ள முடியை வெட்ட வேண்டாம். இப்போது இருக்கும் நீளத்திலேயே விடுங்கள்.',
      trim: 'மேலே உள்ள முடியின் நுனியை மட்டும் வெட்டுங்கள். முடியைக் குட்டையாக்க வேண்டாம்.',
      short:
        'மேலே உள்ள முடி முழுவதையும் குட்டையாக வெட்டுங்கள். முதலில் கொஞ்சம் வெட்டி நீளத்தைக் காட்டுங்கள்.',
    },
    sides: {
      natural:
        'இரண்டு பக்கமும் முடி ஒரே அளவாக இருக்கட்டும், கீழே அதிகம் குட்டையாக்க வேண்டாம். காதுக்குப் பக்கத்தில் மட்டும் லேசாகச் சரிசெய்யுங்கள்.',
      low: 'காதுக்குப் பக்கத்தில் மட்டும் முடியைக் குட்டையாக்குங்கள். காதுக்கு ஒரு விரல் மேலிருந்து மெதுவாக நீளமாக விடுங்கள். அதற்கு மேல் குட்டையாக்க வேண்டாம்.',
      mid: 'காதிலிருந்து தலையின் பாதி உயரம் வரை முடியைக் குட்டையாக்குங்கள். அதற்கு மேல் மெதுவாக நீளமாக விடுங்கள்.',
      high: 'இரண்டு பக்கமும் நன்றாக மேலே வரை முடியைக் குட்டையாக்குங்கள். தலைக்கு மேலே உள்ள முடி மட்டும் நீளமாக இருக்கட்டும்.',
    },
    skin: {
      true: 'காதுக்கும் கழுத்துக்கும் பக்கத்தில் தோல் தெரியும் அளவு குட்டையாக வெட்டலாம். மிகவும் குட்டையான பகுதியை முதலில் எனக்குக் காட்டுங்கள்.',
      false: 'ஜீரோ மெஷினோ ரேசரோ வேண்டாம். தலையின் தோல் தெரியக் கூடாது.',
    },
    fringe: {
      keep: 'முன்பக்க முடியை வெட்ட வேண்டாம். இப்போது இருக்கும் நீளத்திலேயே விடுங்கள்.',
      trim: 'முன்பக்க முடியின் நுனியை மட்டும் வெட்டுங்கள். வெட்டும் முன் கீழே சீவி எனக்குக் காட்டுங்கள்.',
      off: 'முன்பக்க முடியை நெற்றியிலிருந்து மேலே சீவுங்கள். முகத்தில் விழக் கூடாது. வெட்டும் முன் என்னிடம் கேளுங்கள்.',
    },
    neck: {
      natural: 'கழுத்தின் பின்புறம் முடி வளரும் கோட்டிலேயே விடுங்கள். கூர்மையான நேர்க்கோடு வேண்டாம்.',
      round: 'கழுத்தின் பின்புறம் கீழ்க்கோட்டை வளைவாக வெட்டுங்கள். கூர்மையான மூலைகள் வேண்டாம்.',
      square:
        'கழுத்தின் பின்புறம் கீழ்க்கோட்டை நேராக வெட்டுங்கள். இரண்டு பக்கமும் ஒரு மூலை இருக்கட்டும்.',
    },
    checks: [
      'இரண்டு பக்கமும் இந்த நீளம் போதுமா, இன்னும் குறைக்கலாமா?',
      'முன்பக்கம் வெட்டும் முன் எவ்வளவு நீளம் வேண்டும் என்று காட்டுகிறீர்களா?',
      'கண்ணாடியில் கழுத்துப் பகுதியையும் முழு ஹேர்கட்டையும் பார்த்துச் சொல்கிறீர்களா?',
    ],
  },
  gu: {
    parts: ['ઉપર', 'બંને બાજુ', 'કેટલા ટૂંકા', 'આગળ', 'ગરદનની પાછળ'],
    top: {
      keep: 'ઉપરના વાળ કાપશો નહીં. અત્યારે જેટલા લાંબા છે, એટલા જ રહેવા દો.',
      trim: 'ઉપરના વાળના ફક્ત છેડા કાપો. વાળ ટૂંકા ન કરશો.',
      short: 'ઉપરના બધા વાળ ટૂંકા કાપો. પહેલાં થોડા કાપીને મને લંબાઈ બતાવો.',
    },
    sides: {
      natural:
        'બંને બાજુના વાળ એકસરખા રાખો, નીચેથી વધારે ટૂંકા ન કરશો. કાન પાસે ફક્ત થોડું સરખું કરો.',
      low: 'ફક્ત કાન પાસે વાળ ટૂંકા કરો. કાનથી એક આંગળી ઉપરથી વાળ ધીમે ધીમે લાંબા રાખો. એનાથી ઉપર ટૂંકા ન કરશો.',
      mid: 'કાનથી માથાની અડધી ઊંચાઈ સુધી વાળ ટૂંકા કરો. એનાથી ઉપર વાળ ધીમે ધીમે લાંબા રાખો.',
      high: 'બંને બાજુ ઘણે ઊંચે સુધી વાળ ટૂંકા કરો. ફક્ત માથાની ઉપરના વાળ લાંબા રાખો.',
    },
    skin: {
      true: 'કાન અને ગરદન પાસે વાળ એટલા ટૂંકા કરી શકો કે ચામડી દેખાય. સૌથી ટૂંકો ભાગ પહેલાં મને બતાવો.',
      false: 'ઝીરો મશીન કે અસ્ત્રો વાપરશો નહીં. માથાની ચામડી દેખાવી ન જોઈએ.',
    },
    fringe: {
      keep: 'આગળના વાળ કાપશો નહીં. અત્યારે જેટલા લાંબા છે, એટલા જ રહેવા દો.',
      trim: 'આગળના વાળના ફક્ત છેડા કાપો. કાપતાં પહેલાં નીચે ઓળીને મને બતાવો.',
      off: 'આગળના વાળ કપાળથી ઉપરની તરફ ઓળો. વાળ ચહેરા પર ન આવવા જોઈએ. એને કાપતાં પહેલાં મને પૂછો.',
    },
    neck: {
      natural: 'ગરદનની પાછળ વાળ જ્યાં સુધી પોતાની મેળે ઊગે છે, એ જ લાઇન રાખો. એકદમ સીધી લાઇન ન બનાવશો.',
      round: 'ગરદનની પાછળ નીચેની લાઇન ગોળ બનાવો. અણીદાર ખૂણા ન રાખશો.',
      square: 'ગરદનની પાછળ નીચેની લાઇન સીધી બનાવો. બંને બાજુ એક-એક ખૂણો રાખો.',
    },
    checks: [
      'બંને બાજુ આટલી લંબાઈ બરાબર છે કે હજી ટૂંકા કરું?',
      'આગળના વાળ કાપું એ પહેલાં બતાવશો કે કેટલા લાંબા રાખવા છે?',
      'અરીસામાં ગરદનની લાઇન અને આખો કટ જોઈ લેશો?',
    ],
  },
  pa: {
    parts: ['ਉੱਪਰ', 'ਦੋਵੇਂ ਪਾਸੇ', 'ਕਿੰਨੇ ਛੋਟੇ', 'ਅੱਗੇ', 'ਗਰਦਨ ਦੇ ਪਿੱਛੇ'],
    top: {
      keep: 'ਉੱਪਰ ਦੇ ਵਾਲ ਨਾ ਕੱਟੋ। ਹੁਣ ਜਿੰਨੇ ਲੰਮੇ ਹਨ, ਓਨੇ ਹੀ ਰਹਿਣ ਦਿਓ।',
      trim: 'ਉੱਪਰ ਦੇ ਵਾਲਾਂ ਦੇ ਸਿਰਫ਼ ਸਿਰੇ ਕੱਟੋ। ਵਾਲ ਛੋਟੇ ਨਾ ਕਰੋ।',
      short: 'ਉੱਪਰ ਦੇ ਸਾਰੇ ਵਾਲ ਛੋਟੇ ਕਰੋ। ਪਹਿਲਾਂ ਥੋੜ੍ਹੇ ਜਿਹੇ ਕੱਟ ਕੇ ਮੈਨੂੰ ਲੰਬਾਈ ਦਿਖਾਓ।',
    },
    sides: {
      natural:
        'ਦੋਵੇਂ ਪਾਸਿਆਂ ਦੇ ਵਾਲ ਇੱਕੋ ਜਿਹੇ ਰੱਖੋ, ਹੇਠੋਂ ਜ਼ਿਆਦਾ ਛੋਟੇ ਨਾ ਕਰੋ। ਕੰਨਾਂ ਦੇ ਕੋਲ ਸਿਰਫ਼ ਥੋੜ੍ਹਾ ਠੀਕ ਕਰੋ।',
      low: 'ਸਿਰਫ਼ ਕੰਨਾਂ ਦੇ ਕੋਲ ਵਾਲ ਛੋਟੇ ਕਰੋ। ਕੰਨ ਤੋਂ ਇੱਕ ਉਂਗਲ ਉੱਪਰੋਂ ਵਾਲ ਹੌਲੀ-ਹੌਲੀ ਲੰਮੇ ਛੱਡੋ। ਉਸ ਤੋਂ ਉੱਪਰ ਛੋਟੇ ਨਾ ਕਰੋ।',
      mid: 'ਕੰਨਾਂ ਤੋਂ ਲੈ ਕੇ ਸਿਰ ਦੀ ਅੱਧੀ ਉਚਾਈ ਤੱਕ ਵਾਲ ਛੋਟੇ ਕਰੋ। ਉਸ ਤੋਂ ਉੱਪਰ ਵਾਲ ਹੌਲੀ-ਹੌਲੀ ਲੰਮੇ ਛੱਡੋ।',
      high: 'ਦੋਵੇਂ ਪਾਸੇ ਕਾਫ਼ੀ ਉੱਪਰ ਤੱਕ ਵਾਲ ਛੋਟੇ ਕਰੋ। ਸਿਰਫ਼ ਸਿਰ ਦੇ ਉੱਪਰਲੇ ਵਾਲ ਲੰਮੇ ਰੱਖੋ।',
    },
    skin: {
      true: 'ਕੰਨਾਂ ਅਤੇ ਗਰਦਨ ਦੇ ਕੋਲ ਵਾਲ ਇੰਨੇ ਛੋਟੇ ਕਰ ਸਕਦੇ ਹੋ ਕਿ ਚਮੜੀ ਦਿਸੇ। ਸਭ ਤੋਂ ਛੋਟਾ ਹਿੱਸਾ ਪਹਿਲਾਂ ਮੈਨੂੰ ਦਿਖਾਓ।',
      false: 'ਜ਼ੀਰੋ ਮਸ਼ੀਨ ਜਾਂ ਉਸਤਰਾ ਨਾ ਲਗਾਓ। ਸਿਰ ਦੀ ਚਮੜੀ ਨਹੀਂ ਦਿਸਣੀ ਚਾਹੀਦੀ।',
    },
    fringe: {
      keep: 'ਅੱਗੇ ਦੇ ਵਾਲ ਨਾ ਕੱਟੋ। ਹੁਣ ਜਿੰਨੇ ਲੰਮੇ ਹਨ, ਓਨੇ ਹੀ ਰਹਿਣ ਦਿਓ।',
      trim: 'ਅੱਗੇ ਦੇ ਵਾਲਾਂ ਦੇ ਸਿਰਫ਼ ਸਿਰੇ ਕੱਟੋ। ਕੱਟਣ ਤੋਂ ਪਹਿਲਾਂ ਹੇਠਾਂ ਵੱਲ ਕੰਘੀ ਕਰਕੇ ਮੈਨੂੰ ਦਿਖਾਓ।',
      off: 'ਅੱਗੇ ਦੇ ਵਾਲ ਮੱਥੇ ਤੋਂ ਉੱਪਰ ਵੱਲ ਕੰਘੀ ਕਰੋ। ਵਾਲ ਚਿਹਰੇ ਉੱਤੇ ਨਹੀਂ ਆਉਣੇ ਚਾਹੀਦੇ। ਇਨ੍ਹਾਂ ਨੂੰ ਕੱਟਣ ਤੋਂ ਪਹਿਲਾਂ ਮੈਨੂੰ ਪੁੱਛੋ।',
    },
    neck: {
      natural: 'ਗਰਦਨ ਦੇ ਪਿੱਛੇ ਜਿੱਥੇ ਤੱਕ ਵਾਲ ਆਪਣੇ ਆਪ ਉੱਗਦੇ ਹਨ, ਉਹੀ ਲਾਈਨ ਰੱਖੋ। ਤਿੱਖੀ ਸਿੱਧੀ ਲਾਈਨ ਨਾ ਬਣਾਓ।',
      round: 'ਗਰਦਨ ਦੇ ਪਿੱਛੇ ਹੇਠਲੀ ਲਾਈਨ ਗੋਲ ਬਣਾਓ। ਤਿੱਖੇ ਕੋਨੇ ਨਾ ਰੱਖੋ।',
      square: 'ਗਰਦਨ ਦੇ ਪਿੱਛੇ ਹੇਠਲੀ ਲਾਈਨ ਸਿੱਧੀ ਬਣਾਓ। ਦੋਵੇਂ ਪਾਸੇ ਇੱਕ-ਇੱਕ ਕੋਨਾ ਰੱਖੋ।',
    },
    checks: [
      'ਦੋਵੇਂ ਪਾਸੇ ਇੰਨੀ ਲੰਬਾਈ ਠੀਕ ਹੈ ਜਾਂ ਹੋਰ ਛੋਟੇ ਕਰਾਂ?',
      'ਅੱਗੇ ਦੇ ਵਾਲ ਕੱਟਣ ਤੋਂ ਪਹਿਲਾਂ ਦਿਖਾ ਦਿਓਗੇ ਕਿ ਕਿੰਨੇ ਲੰਮੇ ਰੱਖਣੇ ਹਨ?',
      'ਸ਼ੀਸ਼ੇ ਵਿੱਚ ਗਰਦਨ ਦੀ ਲਾਈਨ ਅਤੇ ਪੂਰਾ ਕੱਟ ਦੇਖ ਲਓਗੇ?',
    ],
  },
  or: {
    parts: ['ଉପର', 'ଦୁଇ ପାଖ', 'କେତେ ଛୋଟ', 'ସାମ୍ନା', 'ବେକ ପଛ'],
    top: {
      keep: 'ଉପରର ବାଳ କାଟନ୍ତୁ ନାହିଁ। ଏବେ ଯେତିକି ଲମ୍ବା ଅଛି, ସେତିକି ରହିବାକୁ ଦିଅନ୍ତୁ।',
      trim: 'ଉପର ବାଳର କେବଳ ଶେଷ ଅଂଶ ଟିକେ କାଟନ୍ତୁ। ବାଳ ଛୋଟ କରନ୍ତୁ ନାହିଁ।',
      short: 'ଉପରର ସବୁ ବାଳ ଛୋଟ କରି କାଟନ୍ତୁ। ପ୍ରଥମେ ଟିକେ କାଟି ମୋତେ ଲମ୍ବ ଦେଖାନ୍ତୁ।',
    },
    sides: {
      natural:
        'ଦୁଇ ପାଖର ବାଳ ସମାନ ରଖନ୍ତୁ, ତଳୁ ଅଧିକ ଛୋଟ କରନ୍ତୁ ନାହିଁ। କାନ ପାଖରେ କେବଳ ଟିକେ ସଜାଡ଼ନ୍ତୁ।',
      low: 'କେବଳ କାନ ପାଖରେ ବାଳ ଛୋଟ କରନ୍ତୁ। କାନରୁ ଏକ ଆଙ୍ଗୁଠି ଉପରୁ ବାଳ ଧୀରେ ଧୀରେ ଲମ୍ବା ଛାଡ଼ନ୍ତୁ। ତାହାର ଉପରକୁ ଛୋଟ କରନ୍ତୁ ନାହିଁ।',
      mid: 'କାନରୁ ମୁଣ୍ଡର ଅଧା ଉଚ୍ଚତା ପର୍ଯ୍ୟନ୍ତ ବାଳ ଛୋଟ କରନ୍ତୁ। ତାହାର ଉପରେ ବାଳ ଧୀରେ ଧୀରେ ଲମ୍ବା ଛାଡ଼ନ୍ତୁ।',
      high: 'ଦୁଇ ପାଖରେ ବହୁତ ଉପର ପର୍ଯ୍ୟନ୍ତ ବାଳ ଛୋଟ କରନ୍ତୁ। କେବଳ ମୁଣ୍ଡ ଉପରର ବାଳ ଲମ୍ବା ରଖନ୍ତୁ।',
    },
    skin: {
      true: 'କାନ ଓ ବେକ ପାଖରେ ବାଳ ଏତେ ଛୋଟ କରିପାରିବେ ଯେ ଚମଡ଼ା ଦେଖାଯିବ। ସବୁଠାରୁ ଛୋଟ ଅଂଶ ପ୍ରଥମେ ମୋତେ ଦେଖାନ୍ତୁ।',
      false: 'ଜିରୋ ମେସିନ କିମ୍ବା ଖୁର ଲଗାନ୍ତୁ ନାହିଁ। ମୁଣ୍ଡର ଚମଡ଼ା ଦେଖାଯିବା ଉଚିତ ନୁହେଁ।',
    },
    fringe: {
      keep: 'ସାମ୍ନା ବାଳ କାଟନ୍ତୁ ନାହିଁ। ଏବେ ଯେତିକି ଲମ୍ବା ଅଛି, ସେତିକି ରହିବାକୁ ଦିଅନ୍ତୁ।',
      trim: 'ସାମ୍ନା ବାଳର କେବଳ ଶେଷ ଅଂଶ ଟିକେ କାଟନ୍ତୁ। କାଟିବା ପୂର୍ବରୁ ତଳକୁ କୁଣ୍ଡାଇ ମୋତେ ଦେଖାନ୍ତୁ।',
      off: 'ସାମ୍ନା ବାଳକୁ କପାଳରୁ ଉପରକୁ କୁଣ୍ଡାନ୍ତୁ। ବାଳ ମୁହଁ ଉପରେ ପଡ଼ିବା ଉଚିତ ନୁହେଁ। କାଟିବା ପୂର୍ବରୁ ମୋତେ ପଚାରନ୍ତୁ।',
    },
    neck: {
      natural: 'ବେକ ପଛରେ ବାଳ ଯେଉଁଠି ପର୍ଯ୍ୟନ୍ତ ନିଜେ ବଢ଼େ, ସେହି ଲାଇନ ରଖନ୍ତୁ। ଏକଦମ ସିଧା ଲାଇନ କରନ୍ତୁ ନାହିଁ।',
      round: 'ବେକ ପଛରେ ତଳ ଲାଇନକୁ ଗୋଲ କରନ୍ତୁ। ମୁନିଆ କୋଣ ରଖନ୍ତୁ ନାହିଁ।',
      square: 'ବେକ ପଛରେ ତଳ ଲାଇନକୁ ସିଧା କରନ୍ତୁ। ଦୁଇ ପାଖରେ ଗୋଟିଏ ଗୋଟିଏ କୋଣ ରଖନ୍ତୁ।',
    },
    checks: [
      'ଦୁଇ ପାଖରେ ଏତିକି ଲମ୍ବ ଠିକ ଅଛି ନା ଆଉ ଛୋଟ କରିବି?',
      'ସାମ୍ନା ବାଳ କାଟିବା ପୂର୍ବରୁ କେତେ ଲମ୍ବା ରଖିବି, ଦେଖାଇ ଦେବେ କି?',
      'ଆଇନାରେ ବେକର ଲାଇନ ଓ ପୂରା କଟ୍ ଦେଖିନେବେ କି?',
    ],
  },
}

const order = ['top', 'sides', 'skin', 'fringe', 'neck']
const defaults = { top: 'keep', sides: 'natural', skin: false, fringe: 'keep', neck: 'natural' }
function language(lang) {
  const code = String(lang).toLowerCase().split(/[-_]/)[0]
  return Object.hasOwn(copy, code) ? copy[code] : copy.en
}

export function localLines(plan, lang) {
  const phrases = language(lang)
  return order.map((key) => {
    const value = plan?.[key]
    const valid = key === 'skin' ? typeof value === 'boolean' : typeof value === 'string'
    return phrases[key][valid && Object.hasOwn(phrases[key], value) ? value : defaults[key]]
  })
}

export function localParts(lang) {
  return [...language(lang).parts]
}

export function localChecks(lang) {
  return [...language(lang).checks]
}

export function detectConflict(plan = {}, changes = {}) {
  const reasons = []
  if (changes.skin === true && plan.skin !== true) {
    reasons.push('The current plan keeps the scalp covered. A zero guard or skin fade could expose it.')
  }
  const heights = ['natural', 'low', 'mid', 'high']
  if (heights.includes(plan.sides) && heights.indexOf(changes.sides) > heights.indexOf(plan.sides)) {
    reasons.push(
      plan.sides === 'natural'
        ? 'The plan keeps the sides natural. This adds a fade.'
        : 'This would take the fade higher than agreed.',
    )
  }
  for (const [key, label, levels] of [
    ['top', 'top', ['keep', 'trim', 'short']],
    ['fringe', 'front', ['keep', 'trim', 'off']],
  ]) {
    if (levels.includes(plan[key]) && levels.indexOf(changes[key]) > levels.indexOf(plan[key])) {
      reasons.push(
        key === 'fringe' && changes[key] === 'off'
          ? 'Clearing the forehead could affect the agreed front length. Confirm how to style it first.'
          : 'This would cut the ' + label + ' shorter than agreed.',
      )
    }
  }
  return reasons.join(' ')
}

// This deliberately small vocabulary can be used without sending a recording
// to a provider. Keep negations in the same clause as the words they qualify.
const terms = [
  [/ज़ीरो|जीरो|शून्य|जिरो|ಜೀರೋ|ಜಿರೋ|ஜீரோ|ஜீரொ|ઝીરો|ઝિરો|શૂન્ય|ਜ\u0a3c?ੀਰੋ|ਸਿਫ\u0a3c?ਰ|ଜିରୋ|ଜୀରୋ|ଶୂନ/gu, 'zero'],
  [/ब्लेड|उस्तरा|रेज़र|ರೇಜರ್|ரேசர்|અસ્ત્ર|રેઝર|ਉਸਤਰ|ਰੇਜ\u0a3c?ਰ|ଖୁର|ରେଜର/gu, 'razor'],
  [/स्किन|त्वचा|चमड़ी|ತಲೆಯ ಚರ್ಮ|ಸ್ಕಿನ್|ஸ்கின்|தலைத்தோல்|ચામડી|સ્કિન|ਚਮੜੀ|ਸਕਿਨ|ଚମଡ\u0b3cା|ସ୍କିନ/gu, 'skin'],
  [/नहीं|नही|मत|बिना|ಬೇಡ|ಮಾಡಬೇಡಿ|ಕಾಣಬಾರದು|ಬಾರದು|வேண்டாம்|கூடாது|નહીં|નહી|નહિ|મત|નથી|ਨਹੀਂ|ਨਹੀ|ਬਿਨਾਂ|ନାହିଁ|ନାହି|ନୁହେଁ/gu, 'no'],
  // Short words that are also the start of longer ones.
  [/(?<=^|\s)(?:ના|ન|ਨਾ|ਨ|ନା)(?=$|[\s,।.!?])/gu, 'no'],
  [/साइड|बगल|बाज़ू|बाजू|ಬದಿಯ|ಬದಿಗಳಲ್ಲಿ|ಸೈಡ್|பக்கமும்|சைடு/gu, 'sides'],
  [/ऊपर|टॉप|ಮೇಲಿನ|ಮೇಲೆ|ಟಾಪ್|மேலே|டாப்/gu, 'top'],
  [/आगे|सामने|फ्रंट|फ्रिंज|ಮುಂದಿನ|ಫ್ರಂಟ್|முன்பக்க|முன்னாடி/gu, 'front'],
  [/गर्दन|नेकलाइन|पीछे|ಕತ್ತಿನ|கழுத்தில்|நெக்லைன்/gu, 'neck'],
  [/फ़ेड|फेड|फैड|ಫೇಡ್|ஃபேட்|பேட்/gu, 'fade'],
  [/टेपर|ಟೇಪರ್|டேப்பர்/gu, 'taper'],
  [/लो|ಲೋ|லோ/gu, 'low'],
  [/मिड|ಮಿಡ್|மிட்/gu, 'mid'],
  [/हाई|ಹೈ|ஹை/gu, 'high'],
  [/थोड़[ाेी]|हल्क[ाेी]|ಸ್ವಲ್ಪ|கொஞ்சம்|லேசாக/gu, 'slightly'],
  [/छोट[ेाी]|कम|चोट[ेाी]|ಚಿಕ್ಕ|குட்டை/gu, 'short'],
  [/ट्रिम|ट्रिमिंग|ಟ್ರಿಮ್|டிரிம்/gu, 'trim'],
  [/लंब[ेाी]|लम्ब[ेाी]|ಹಾಗೇ|அப்படியே/gu, 'long'],
  [/काट|कट|कतर|ಕತ್ತರಿಸ|வெட்ட/gu, 'cut'],
  [/गोल|राउंड|ದುಂಡ|வளைவாக/gu, 'round'],
  [/चौकोर|स्क्वायर|ಚೌಕ|சதுர/gu, 'square'],
  [/नेचुरल|नैचुरल|साधारण|ಸಹಜ|இயல்பாக/gu, 'natural'],
  [/और|लेकिन|मगर|ಆದರೆ|ಮತ್ತು|மற்றும்|ஆனால்/gu, ','],
  [/(?:^|\s)या(?=\s)|ಅಥವಾ|அல்லது/gu, 'or'],
]

function normalize(text) {
  let s = String(text || '')
    .slice(0, 1600)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966))
    .replace(/[’']/g, '')
    .replace(/[-–]/g, ' ')
    .replace(/[\r\n]+/g, ',')
  for (const [matcher, replacement] of terms) s = s.replace(matcher, ' ' + replacement + ' ')
  return s
    .replace(
      /\b(?:dont|doesnt|do not|cannot|cant|mat|nahi+n?|nai|avoid|without|never|skip|nahin|beda|vendam|wouldnt|shouldnt|wont)\b/g,
      'no',
    )
    .replace(/\b(?:upar|oopar|uper|uppar|crown)\b/g, 'top')
    .replace(/\b(?:aage|aagay|agey|saamne|bangs?|fringe)\b/g, 'front')
    .replace(/\b(?:peech[he]+|piche|gardan|neckline|nape)\b/g, 'neck')
    .replace(/\b(?:chh?ot(?:a|i|e)|kam|shorter|shorten)\b/g, 'short')
    .replace(/\b(?:thod[aei]|thor[aei]|halk[aei]|little|light(?:ly)?|just the ends|lil)\b/g, 'slightly')
    .replace(/\b(?:lamb[aei]|longer|untouched|alone|untrimmed)\b/g, 'long')
    .replace(/\b(?:gola?|rounded)\b/g, 'round')
    .replace(/\b(?:squared|chaukor)\b/g, 'square')
    .replace(/\b(?:medium|middle)\b/g, 'mid')
    .replace(/\b(?:trimmed|trimming|trims)\b/g, 'trim')
    .replace(/\b(?:ziro|z[eia]ero|0)\b/g, 'zero')
    .replace(/(?:\bnumber|नंबर)\s+zero\b/g, 'zero')
    .replace(/\b(?:skinhead|bald|takla|scalp)\b/g, 'skin')
    .replace(/\b(?:no problem|no worries|no issue)\b/g, '')
    .replace(
      /\bno (?:go|use|make it|use the|a|want a|want|need|do a|do|take it to|go to|go down to) /g,
      'no ',
    )
    .replace(/\bno (?:skin fade|zero|razor) or (?:zero|razor|skin fade)\b/g, 'no zero')
    .replace(/\s+/g, ' ')
    .trim()
}

const clarify = (question) => ({
  summary: 'The plan is unchanged.',
  changes: {},
  question,
  conflict: false,
  reason: '',
  prism: false,
})

export function localConsult(text, plan = {}, role = 'customer') {
  const phrase = normalize(text)
  // The card has no numeric fields. Never conflate the amount to remove
  // with the requested remaining length, or guess a clipper attachment.
  if (
    /\d|\b(?:inch(?:es)?|mm|cm|centimet(?:re|er)s?|millimet(?:re|er)s?|number|guard number|half|fraction|finger(?:s)?|inchh?)\b|इंच|नंबर|ಸೆಂಮೀ|ಇಂಚು|இன்ச்/u.test(
      phrase,
    )
  ) {
    return clarify(
      'Add the measurement to your notes. How much should stay, and where should the barber use that length or guard?',
    )
  }
  if (
    /\b(?:or|maybe|unsure|undecided|shouldnt|perhaps|not sure|if|higher than|lower than|between|instead of|rather than|last time|previously)\b/.test(
      phrase,
    )
  ) {
    return clarify('Which single option and area should go on the card?')
  }

  const proposals = {}
  let uncertain = false
  function request(key, value) {
    if (Object.hasOwn(proposals, key) && proposals[key] !== value) uncertain = true
    proposals[key] = value
  }
  const clauses = phrase.split(
    /[,\n;।.!?]+|\b(?:but|and|aur|lekin|magar)\b|\s+(?=no (?:skin|zero|razor|fade|taper)\b)/,
  )
  for (const raw of clauses) {
    const clause = raw.trim()
    if (!clause) continue
    const neg = /\b(?:no|not|stop|na)\b/.test(clause)
    const top = /\btop\b/.test(clause)
    const fringe = /\bfront\b/.test(clause)
    const sides = /\b(?:sides?|fade|taper|tapered|faded)\b/.test(clause)
    const neck = /\b(?:neck|back)\b/.test(clause)
    const skin =
      /\b(?:zero|razor|blade|shaved?|usta?ra|skin (?:fade|taper|dikh\w+)|(?:expose|show|to|into) (?:my |the )?skin)\b/.test(
        clause,
      ) ||
      (neg && /\bskin\b/.test(clause))
    const trim = /\b(?:trim|dust|tidy|tips|ends|slightly)\b/.test(clause)
    const short = /\bshort\b/.test(clause)
    const keep = /\b(?:long|length|as is|same|as it is)\b/.test(clause)
    if (/^(?:no|not|na)$|\b(?:no|not)\b.*\b(?:no|not)\b/.test(clause)) uncertain = true
    // A request to shave the beard or the top does not permit a skin fade.
    if (skin) {
      if (
        /\b(?:beard|eyebrows?|moustache|mustache|daadi|dadhi)\b|दाढ़ी|दाढी|ಮೀಸೆ|தாடி/u.test(clause) ||
        ((top || fringe || neck) && !sides)
      )
        uncertain = true
      else request('skin', !neg)
    }
    if (sides && !neg) {
      for (const height of ['natural', 'low', 'mid', 'high']) {
        if (clause.split(' ').includes(height)) request('sides', height)
      }
      if (/\b(?:around|above) (?:the )?ears\b/.test(clause) && /\b(?:fade|taper)\b/.test(clause))
        request('sides', 'low')
    } else if (
      neg &&
      !skin &&
      /\b(?:no fade|no taper|fade no|taper no)\b/.test(clause) &&
      !/\b(?:high|low|mid)\b/.test(clause)
    ) {
      request('sides', 'natural')
      request('skin', false)
    }
    if (neck && !neg) {
      for (const shape of ['natural', 'round', 'square']) {
        if (clause.split(' ').includes(shape)) request('neck', shape)
      }
    }
    if (top || fringe) {
      const region = top ? 'top' : 'fringe'
      if (top && fringe) uncertain = true
      else if (neg && /\b(?:touch|cut|trim|short|change|reduce|take|remove)\b/.test(clause))
        request(region, 'keep')
      else if (!neg) {
        if (
          fringe &&
          /\b(?:off (?:my |the )?forehead|clear (?:my |the )?forehead|above (?:my |the )?forehead)\b/.test(
            clause,
          )
        )
          request(region, 'off')
        else if (trim) request(region, 'trim')
        else if (short && top) request('top', 'short')
        else if (short && fringe) uncertain = true
        else if (keep || /\b(?:leave|keep)\b/.test(clause)) request(region, 'keep')
      }
    }
  }
  if (proposals.sides === 'natural' && proposals.skin === true) uncertain = true
  if (uncertain)
    return clarify('Please confirm one change at a time. Which part should change, and by how much?')
  if (!Object.keys(proposals).length) {
    return clarify(
      'Try “low fade”, “trim the top” or “round the neckline”, or adjust the card directly. Which area should change?',
    )
  }
  const changes = Object.fromEntries(
    Object.entries(proposals).filter(([key, value]) => plan[key] !== value),
  )
  const reason = detectConflict(plan, changes)
  const instructions = order
    .filter((key) => Object.hasOwn(changes, key))
    .map((key) => copy.en[key][changes[key]])
  const speaker = role === 'barber' ? 'Barber' : 'Customer'
  return {
    summary: instructions.length
      ? speaker + ' suggests a change. ' + instructions.join(' ')
      : 'This already matches the plan.',
    changes,
    question: '',
    conflict: Boolean(reason),
    reason,
    prism: false,
  }
}
