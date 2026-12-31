import { uiT } from './i18n';
import { db } from './database';
import { queueProfileSync } from './profileLinkService';

export const DEFAULT_PROFILE = {
  name: '',
  favoriteColor: '#8b7cf6',
  hasSpecialPerson: false,
  specialSectionEnabled: false,
  specialPersonName: '',
  specialPersonColor: '#f472b6',
  anniversaryDate: '',
  studiesEnabled: false,
  educationLevel: '',
  notificationSound: true,
  notificationVibration: true,
  dailySummaryEnabled: true,
  dailySummaryNotificationEnabled: false,
  dailySummaryTime: '08:00',
  backupReminderEnabled: true,
  backupReminderDay: 0,
  backupReminderTime: '18:00',
  onboardingCompleted: false
};

export const educationLevels = [
  { id: 'school', label: uiT('Colegio') },
  { id: 'institute', label: uiT('Instituto') },
  { id: 'university', label: uiT('Universidad') },
  { id: 'other', label: uiT('Otros estudios') }
];

export async function getProfile() {
  const setting = await db.settings.get('profile');

  return {
    ...DEFAULT_PROFILE,
    studiesEnabled: Boolean(setting?.value?.onboardingCompleted),
    educationLevel: setting?.value?.onboardingCompleted
      ? 'university'
      : '',
    ...setting?.value
  };
}

export async function saveProfile(
  profile,
  { accountId = null } = {}
) {
  return db.transaction('rw', db.settings, async () => {
    const currentProfile = await getProfile();

    const updatedProfile = {
      ...currentProfile,
      ...profile
    };

    const identityChanged =
      currentProfile.name !== updatedProfile.name ||
      currentProfile.favoriteColor !==
      updatedProfile.favoriteColor;

    await db.settings.put({
      key: 'profile',
      value: updatedProfile
    });

    if (accountId && identityChanged) {
      await queueProfileSync(
        accountId,
        updatedProfile
      );
    }

    return updatedProfile;
  });
}