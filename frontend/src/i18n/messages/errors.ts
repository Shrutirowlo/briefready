import { defineMessages } from '../core';

/**
 * Translations for stable, machine-readable backend error codes (`{"error": "<code>"}`).
 * Only codes whose meaning is specific are listed. Generic codes (e.g. `conflict`, `entity_not_found`)
 * keep the server's English message as the fallback because the server text carries the detail.
 */
export default defineMessages(
  {
    network_error: 'Unable to reach the BriefReady server. Check your connection and try again.',
    validation_error: 'Some fields are invalid. Please review the form and try again.',
    rate_limit_exceeded: 'Too many requests. Please wait a moment and try again.',
    authentication_required: 'Please sign in to continue.',
    session_expired: 'Your session has expired. Please sign in again.',
    csrf_invalid: 'Your session security token is out of date. Refresh the page and try again.',
    forbidden: 'You do not have permission to perform this action.',
    brief_not_found: 'This project could not be found.',

    // Authentication & account
    invalid_email: 'Please enter a valid email address.',
    invalid_credentials: 'Invalid email or password.',
    account_inactive: 'This account has been deactivated.',
    account_exists: 'An account with this email address already exists.',
    password_mismatch: 'Passwords do not match.',
    current_password_incorrect: 'Your current password is incorrect.',
    weak_password: 'Password must be at least 8 characters long.',

    // Password reset OTP
    otp_invalid: 'The verification code is incorrect. Please check the email and try again.',
    otp_expired: 'This verification code has expired. Please request a new code.',
    otp_attempts_exceeded: 'Too many incorrect attempts. Please request a new verification code.',
    otp_not_found: 'No active verification code was found. Please request a new code.',
    otp_cooldown: 'Please wait before requesting another code.',
    reset_token_invalid: 'This password reset session is invalid or has already been used. Please start again.',
    reset_token_expired: 'This password reset session has expired. Please request a new code.',

    // Email delivery
    smtp_not_configured: 'Email delivery is not configured on the server. Please contact the BriefReady administrator.',
    smtp_auth_failed: 'The email server rejected its login. Please contact the BriefReady administrator.',
    smtp_address_rejected: 'The email server rejected the sender or recipient address.',
    smtp_delivery_failed: 'We could not send the email right now. Please try again in a few minutes.',
    email_delivery_failed: 'We could not send the email right now. Please try again in a few minutes.',

    // Client portal
    invitation_not_found: 'This invitation link is invalid or no longer exists.',
    invitation_revoked: 'This invitation link has been revoked by the project lead.',
    invitation_used: 'This one-time invitation has already been submitted.',
    invitation_expired: 'This invitation link has expired. Please ask for a new link.',
    invitation_locked: 'Too many failed attempts. This invitation is temporarily locked for 15 minutes.',
    invalid_access_code: 'Invalid access code. Please check the code that was shared with you.',
    otp_required: 'Email verification is required before opening this questionnaire.',
    invalid_otp: 'The email verification code is incorrect.',

    // Voice & audio
    invalid_audio: 'The audio file could not be processed. Please try another recording.',
    audio_empty: 'The audio recording is empty. Please record or choose another file.',
    audio_too_large: 'The audio file is larger than the 10 MB limit.',
    audio_too_long: 'The audio recording is longer than the allowed duration.',
    audio_unsupported_type: 'This audio format is not supported. Use MP3, WAV, M4A, WebM, OGG or MP4 audio.',
    transcription_unavailable: 'Audio transcription is not available on this server. Use live dictation or type your answer.',
    transcription_failed: 'The speech service could not transcribe this recording. Try again, or type your answer.',
    change_request_invalid_transition: 'This change request cannot be moved to that status from its current state.',
    scope_reference_missing: 'There is no approved scope yet. Approve an agreement version to compare requests against it.',
    gemini_unavailable: 'AI analysis is not configured on this server. BriefReady is using its built-in rule-based analysis instead.',
    gemini_api_error: 'The AI service did not respond correctly. Please try again.',
    empty_transcript: 'No text was recognised. Please try again or type your answer.',

    // Scope Creep Radar
    change_request_not_pending: 'This change request has already been decided.',
    change_request_duplicate: 'This request has already been analysed for this project.',
    change_request_needs_freelancer_review: 'The freelancer must review this change request before the client can decide.',

    // Integrations
    github_not_connected: 'GitHub is not connected. Connect GitHub from Settings first.',
    github_oauth_not_configured: 'GitHub integration is not configured on this server.',
    jira_not_connected: 'Jira is not connected. Connect Jira from Settings first.',
    jira_oauth_not_configured: 'Jira integration is not configured on this server.',
    google_not_connected: 'Google Calendar is not connected. Connect it from Settings first.',
    google_oauth_not_configured: 'Google Calendar integration is not configured on this server.',
  },
  {
    hi: {
      network_error: 'BriefReady सर्वर से संपर्क नहीं हो सका। अपना कनेक्शन जाँचें और फिर से कोशिश करें।',
      validation_error: 'कुछ फ़ील्ड सही नहीं हैं। कृपया फ़ॉर्म जाँचें और फिर से कोशिश करें।',
      rate_limit_exceeded: 'बहुत अधिक अनुरोध। कृपया कुछ देर रुककर फिर से कोशिश करें।',
      authentication_required: 'जारी रखने के लिए कृपया साइन इन करें।',
      session_expired: 'आपका सत्र समाप्त हो गया है। कृपया फिर से साइन इन करें।',
      csrf_invalid: 'आपका सुरक्षा टोकन पुराना हो गया है। पेज रीफ़्रेश करें और फिर से कोशिश करें।',
      forbidden: 'आपको यह कार्य करने की अनुमति नहीं है।',
      brief_not_found: 'यह प्रोजेक्ट नहीं मिला।',

      invalid_email: 'कृपया एक मान्य ईमेल पता दर्ज करें।',
      invalid_credentials: 'ईमेल या पासवर्ड गलत है।',
      account_inactive: 'यह खाता निष्क्रिय कर दिया गया है।',
      account_exists: 'इस ईमेल पते से पहले से एक खाता मौजूद है।',
      password_mismatch: 'पासवर्ड मेल नहीं खाते।',
      current_password_incorrect: 'आपका वर्तमान पासवर्ड गलत है।',
      weak_password: 'पासवर्ड कम से कम 8 अक्षरों का होना चाहिए।',

      otp_invalid: 'सत्यापन कोड गलत है। कृपया ईमेल जाँचें और फिर से कोशिश करें।',
      otp_expired: 'यह सत्यापन कोड समाप्त हो गया है। कृपया नया कोड मँगाएँ।',
      otp_attempts_exceeded: 'बहुत अधिक गलत प्रयास। कृपया नया सत्यापन कोड मँगाएँ।',
      otp_not_found: 'कोई सक्रिय सत्यापन कोड नहीं मिला। कृपया नया कोड मँगाएँ।',
      otp_cooldown: 'नया कोड मँगाने से पहले कृपया थोड़ा इंतज़ार करें।',
      reset_token_invalid: 'यह पासवर्ड रीसेट सत्र अमान्य है या पहले ही उपयोग हो चुका है। कृपया फिर से शुरू करें।',
      reset_token_expired: 'यह पासवर्ड रीसेट सत्र समाप्त हो गया है। कृपया नया कोड मँगाएँ।',

      smtp_not_configured: 'सर्वर पर ईमेल भेजने की सुविधा कॉन्फ़िगर नहीं है। कृपया BriefReady व्यवस्थापक से संपर्क करें।',
      smtp_auth_failed: 'ईमेल सर्वर ने लॉगिन अस्वीकार कर दिया। कृपया BriefReady व्यवस्थापक से संपर्क करें।',
      smtp_address_rejected: 'ईमेल सर्वर ने भेजने वाले या प्राप्तकर्ता का पता अस्वीकार कर दिया।',
      smtp_delivery_failed: 'अभी ईमेल नहीं भेजा जा सका। कृपया कुछ मिनट बाद फिर से कोशिश करें।',
      email_delivery_failed: 'अभी ईमेल नहीं भेजा जा सका। कृपया कुछ मिनट बाद फिर से कोशिश करें।',

      invitation_not_found: 'यह आमंत्रण लिंक अमान्य है या अब मौजूद नहीं है।',
      invitation_revoked: 'प्रोजेक्ट लीड ने यह आमंत्रण लिंक रद्द कर दिया है।',
      invitation_used: 'यह एक बार उपयोग होने वाला आमंत्रण पहले ही सबमिट हो चुका है।',
      invitation_expired: 'यह आमंत्रण लिंक समाप्त हो गया है। कृपया नया लिंक माँगें।',
      invitation_locked: 'बहुत अधिक असफल प्रयास। यह आमंत्रण 15 मिनट के लिए अस्थायी रूप से लॉक है।',
      invalid_access_code: 'एक्सेस कोड गलत है। कृपया आपके साथ साझा किया गया कोड जाँचें।',
      otp_required: 'प्रश्नावली खोलने से पहले ईमेल सत्यापन आवश्यक है।',
      invalid_otp: 'ईमेल सत्यापन कोड गलत है।',

      invalid_audio: 'ऑडियो फ़ाइल प्रोसेस नहीं हो सकी। कृपया कोई दूसरी रिकॉर्डिंग आज़माएँ।',
      audio_empty: 'ऑडियो रिकॉर्डिंग खाली है। कृपया फिर से रिकॉर्ड करें या दूसरी फ़ाइल चुनें।',
      audio_too_large: 'ऑडियो फ़ाइल 10 MB की सीमा से बड़ी है।',
      audio_too_long: 'ऑडियो रिकॉर्डिंग अनुमत अवधि से लंबी है।',
      audio_unsupported_type: 'यह ऑडियो फ़ॉर्मैट समर्थित नहीं है। MP3, WAV, M4A, WebM, OGG या MP4 ऑडियो का उपयोग करें।',
      transcription_unavailable: 'इस सर्वर पर ऑडियो ट्रांसक्रिप्शन उपलब्ध नहीं है। लाइव डिक्टेशन का उपयोग करें या अपना उत्तर टाइप करें।',
      transcription_failed: 'स्पीच सेवा इस रिकॉर्डिंग को ट्रांसक्राइब नहीं कर सकी। फिर से प्रयास करें या अपना उत्तर टाइप करें।',
      change_request_invalid_transition: 'इस परिवर्तन अनुरोध को इसकी वर्तमान स्थिति से उस स्थिति में नहीं ले जाया जा सकता।',
      scope_reference_missing: 'अभी कोई स्वीकृत स्कोप नहीं है। अनुरोधों की तुलना के लिए एक अनुबंध संस्करण स्वीकृत करें।',
      gemini_unavailable: 'इस सर्वर पर AI विश्लेषण कॉन्फ़िगर नहीं है। BriefReady अपने नियम-आधारित विश्लेषण का उपयोग कर रहा है।',
      gemini_api_error: 'AI सेवा ने सही जवाब नहीं दिया। कृपया फिर से कोशिश करें।',
      empty_transcript: 'कोई टेक्स्ट पहचाना नहीं गया। कृपया फिर से कोशिश करें या अपना उत्तर टाइप करें।',

      change_request_not_pending: 'इस बदलाव अनुरोध पर पहले ही निर्णय हो चुका है।',
      change_request_duplicate: 'इस प्रोजेक्ट के लिए यह अनुरोध पहले ही जाँचा जा चुका है।',
      change_request_needs_freelancer_review: 'क्लाइंट के निर्णय से पहले फ़्रीलांसर को इस बदलाव अनुरोध की समीक्षा करनी होगी।',

      github_not_connected: 'GitHub कनेक्ट नहीं है। पहले सेटिंग्स से GitHub कनेक्ट करें।',
      github_oauth_not_configured: 'इस सर्वर पर GitHub इंटीग्रेशन कॉन्फ़िगर नहीं है।',
      jira_not_connected: 'Jira कनेक्ट नहीं है। पहले सेटिंग्स से Jira कनेक्ट करें।',
      jira_oauth_not_configured: 'इस सर्वर पर Jira इंटीग्रेशन कॉन्फ़िगर नहीं है।',
      google_not_connected: 'Google Calendar कनेक्ट नहीं है। पहले सेटिंग्स से इसे कनेक्ट करें।',
      google_oauth_not_configured: 'इस सर्वर पर Google Calendar इंटीग्रेशन कॉन्फ़िगर नहीं है।',
    },
    mr: {
      network_error: 'BriefReady सर्व्हरशी संपर्क होऊ शकला नाही. तुमचे कनेक्शन तपासा आणि पुन्हा प्रयत्न करा.',
      validation_error: 'काही फील्ड चुकीची आहेत. कृपया फॉर्म तपासा आणि पुन्हा प्रयत्न करा.',
      rate_limit_exceeded: 'खूप जास्त विनंत्या. कृपया थोडा वेळ थांबून पुन्हा प्रयत्न करा.',
      authentication_required: 'पुढे जाण्यासाठी कृपया साइन इन करा.',
      session_expired: 'तुमचे सत्र संपले आहे. कृपया पुन्हा साइन इन करा.',
      csrf_invalid: 'तुमचा सुरक्षा टोकन जुना झाला आहे. पेज रिफ्रेश करा आणि पुन्हा प्रयत्न करा.',
      forbidden: 'ही कृती करण्याची तुम्हाला परवानगी नाही.',
      brief_not_found: 'हा प्रकल्प सापडला नाही.',

      invalid_email: 'कृपया वैध ईमेल पत्ता प्रविष्ट करा.',
      invalid_credentials: 'ईमेल किंवा पासवर्ड चुकीचा आहे.',
      account_inactive: 'हे खाते निष्क्रिय केले आहे.',
      account_exists: 'या ईमेल पत्त्याने आधीच एक खाते अस्तित्वात आहे.',
      password_mismatch: 'पासवर्ड जुळत नाहीत.',
      current_password_incorrect: 'तुमचा सध्याचा पासवर्ड चुकीचा आहे.',
      weak_password: 'पासवर्ड किमान 8 अक्षरांचा असावा.',

      otp_invalid: 'पडताळणी कोड चुकीचा आहे. कृपया ईमेल तपासा आणि पुन्हा प्रयत्न करा.',
      otp_expired: 'हा पडताळणी कोड कालबाह्य झाला आहे. कृपया नवीन कोड मागवा.',
      otp_attempts_exceeded: 'खूप चुकीचे प्रयत्न झाले. कृपया नवीन पडताळणी कोड मागवा.',
      otp_not_found: 'कोणताही सक्रिय पडताळणी कोड सापडला नाही. कृपया नवीन कोड मागवा.',
      otp_cooldown: 'नवीन कोड मागवण्यापूर्वी कृपया थोडा वेळ थांबा.',
      reset_token_invalid: 'हे पासवर्ड रीसेट सत्र अवैध आहे किंवा आधीच वापरले गेले आहे. कृपया पुन्हा सुरुवात करा.',
      reset_token_expired: 'हे पासवर्ड रीसेट सत्र कालबाह्य झाले आहे. कृपया नवीन कोड मागवा.',

      smtp_not_configured: 'सर्व्हरवर ईमेल पाठवण्याची सुविधा कॉन्फिगर केलेली नाही. कृपया BriefReady प्रशासकाशी संपर्क साधा.',
      smtp_auth_failed: 'ईमेल सर्व्हरने लॉगिन नाकारले. कृपया BriefReady प्रशासकाशी संपर्क साधा.',
      smtp_address_rejected: 'ईमेल सर्व्हरने पाठवणाऱ्याचा किंवा प्राप्तकर्त्याचा पत्ता नाकारला.',
      smtp_delivery_failed: 'आत्ता ईमेल पाठवता आला नाही. कृपया काही मिनिटांनी पुन्हा प्रयत्न करा.',
      email_delivery_failed: 'आत्ता ईमेल पाठवता आला नाही. कृपया काही मिनिटांनी पुन्हा प्रयत्न करा.',

      invitation_not_found: 'ही आमंत्रण लिंक अवैध आहे किंवा आता अस्तित्वात नाही.',
      invitation_revoked: 'प्रकल्प प्रमुखाने ही आमंत्रण लिंक रद्द केली आहे.',
      invitation_used: 'हे एकदाच वापरता येणारे आमंत्रण आधीच सबमिट झाले आहे.',
      invitation_expired: 'ही आमंत्रण लिंक कालबाह्य झाली आहे. कृपया नवीन लिंक मागवा.',
      invitation_locked: 'खूप अयशस्वी प्रयत्न झाले. हे आमंत्रण 15 मिनिटांसाठी तात्पुरते लॉक केले आहे.',
      invalid_access_code: 'ॲक्सेस कोड चुकीचा आहे. कृपया तुम्हाला दिलेला कोड तपासा.',
      otp_required: 'प्रश्नावली उघडण्यापूर्वी ईमेल पडताळणी आवश्यक आहे.',
      invalid_otp: 'ईमेल पडताळणी कोड चुकीचा आहे.',

      invalid_audio: 'ऑडिओ फाइल प्रक्रिया करता आली नाही. कृपया दुसरी रेकॉर्डिंग वापरून पहा.',
      audio_empty: 'ऑडिओ रेकॉर्डिंग रिकामी आहे. कृपया पुन्हा रेकॉर्ड करा किंवा दुसरी फाइल निवडा.',
      audio_too_large: 'ऑडिओ फाइल 10 MB मर्यादेपेक्षा मोठी आहे.',
      audio_too_long: 'ऑडिओ रेकॉर्डिंग परवानगी असलेल्या कालावधीपेक्षा लांब आहे.',
      audio_unsupported_type: 'हा ऑडिओ फॉरमॅट समर्थित नाही. MP3, WAV, M4A, WebM, OGG किंवा MP4 ऑडिओ वापरा.',
      transcription_unavailable: 'या सर्व्हरवर ऑडिओ ट्रान्सक्रिप्शन उपलब्ध नाही. लाइव्ह डिक्टेशन वापरा किंवा तुमचे उत्तर टाइप करा.',
      transcription_failed: 'स्पीच सेवा हे रेकॉर्डिंग ट्रान्सक्राइब करू शकली नाही. पुन्हा प्रयत्न करा किंवा तुमचे उत्तर टाइप करा.',
      change_request_invalid_transition: 'हा बदल विनंती सध्याच्या स्थितीतून त्या स्थितीत नेता येत नाही.',
      scope_reference_missing: 'अद्याप कोणताही मंजूर स्कोप नाही. विनंत्यांची तुलना करण्यासाठी कराराची एक आवृत्ती मंजूर करा.',
      gemini_unavailable: 'या सर्व्हरवर AI विश्लेषण कॉन्फिगर केलेले नाही. BriefReady त्याचे नियम-आधारित विश्लेषण वापरत आहे.',
      gemini_api_error: 'AI सेवेने योग्य प्रतिसाद दिला नाही. कृपया पुन्हा प्रयत्न करा.',
      empty_transcript: 'कोणताही मजकूर ओळखला गेला नाही. कृपया पुन्हा प्रयत्न करा किंवा तुमचे उत्तर टाइप करा.',

      change_request_not_pending: 'या बदल विनंतीवर आधीच निर्णय झाला आहे.',
      change_request_duplicate: 'या प्रकल्पासाठी ही विनंती आधीच तपासली गेली आहे.',
      change_request_needs_freelancer_review: 'क्लायंटच्या निर्णयापूर्वी फ्रीलान्सरने या बदल विनंतीचे पुनरावलोकन करणे आवश्यक आहे.',

      github_not_connected: 'GitHub कनेक्ट केलेले नाही. आधी सेटिंग्जमधून GitHub कनेक्ट करा.',
      github_oauth_not_configured: 'या सर्व्हरवर GitHub इंटिग्रेशन कॉन्फिगर केलेले नाही.',
      jira_not_connected: 'Jira कनेक्ट केलेले नाही. आधी सेटिंग्जमधून Jira कनेक्ट करा.',
      jira_oauth_not_configured: 'या सर्व्हरवर Jira इंटिग्रेशन कॉन्फिगर केलेले नाही.',
      google_not_connected: 'Google Calendar कनेक्ट केलेले नाही. आधी सेटिंग्जमधून ते कनेक्ट करा.',
      google_oauth_not_configured: 'या सर्व्हरवर Google Calendar इंटिग्रेशन कॉन्फिगर केलेले नाही.',
    },
  }
);
