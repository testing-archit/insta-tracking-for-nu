// Days worth planning a post around. 2027 dates were checked on 26 December 2026 against the Government of India holiday list and a panchang.
export interface KeyDate { date: string; name: string; note?: string }
export const KEY_DATES: KeyDate[] = [
  ['2027-01-01', 'New Year’s Day'], ['2027-01-13', 'Lohri', 'Some calendars say 14 January'], ['2027-01-14', 'Makar Sankranti and Pongal', 'Some calendars say 15 January'], ['2027-01-26', 'Republic Day'], ['2027-02-11', 'Basant Panchami'], ['2027-02-14', 'Valentine’s Day'],
  ['2027-03-06', 'Maha Shivratri'], ['2027-03-08', 'International Women’s Day'], ['2027-03-10', 'Eid al-Fitr', 'Can move a day with the moon'], ['2027-03-22', 'Holi', 'The government holiday is on 23 March'], ['2027-03-26', 'Good Friday'], ['2027-03-28', 'Easter'],
  ['2027-04-07', 'Gudi Padwa, Ugadi and Navratri begins'], ['2027-04-14', 'Baisakhi and Vishu'], ['2027-04-15', 'Ram Navami'], ['2027-05-09', 'Mother’s Day'], ['2027-05-17', 'Eid al-Adha', 'Can move a day with the moon'], ['2027-06-20', 'Father’s Day'], ['2027-06-21', 'World Music Day'],
  ['2027-08-01', 'Friendship Day'], ['2027-08-04', 'Hariyali Teej'], ['2027-08-15', 'Independence Day'], ['2027-08-17', 'Raksha Bandhan'], ['2027-08-25', 'Janmashtami'], ['2027-09-04', 'Ganesh Chaturthi'], ['2027-09-12', 'Onam'],
  ['2027-10-02', 'Gandhi Jayanti'], ['2027-10-06', 'Durga Puja', '6 to 8 October'], ['2027-10-09', 'Dussehra'], ['2027-10-18', 'Karwa Chauth'], ['2027-10-27', 'Dhanteras'], ['2027-10-29', 'Diwali'], ['2027-10-31', 'Bhai Dooj'], ['2027-11-04', 'Chhath Puja'], ['2027-11-14', 'Children’s Day and Guru Nanak Jayanti'],
  ['2027-12-25', 'Christmas'], ['2027-12-31', 'New Year’s Eve'], ['2026-12-31', 'New Year’s Eve'],
].map(([date, name, note]) => ({ date, name, note }));
/** Months when most Indian weddings happen. Deliberately rough: auspicious dates differ by family and calendar. */
export const SEASONS = [{ from: '2027-01-16', to: '2027-03-12', name: 'Wedding season' }, { from: '2027-04-16', to: '2027-07-05', name: 'Wedding season' }, { from: '2027-11-15', to: '2027-12-14', name: 'Wedding season' }];
export const KNOWN_UNTIL = '2027-12-31';
