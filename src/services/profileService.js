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
  { id: 'school', label: 'Colegio' },
  { id: 'institute', label: 'Instituto' },
  { id: 'university', label: 'Universidad' },
  { id: 'other', label: 'Otros estudios' }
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