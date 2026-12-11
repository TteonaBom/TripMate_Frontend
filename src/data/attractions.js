export const TYPES = { 12: '관광지', 14: '문화시설', 15: '축제/공연/행사', 25: '여행코스', 28: '레포츠', 32: '숙박', 38: '쇼핑', 39: '음식점' };
export const ICONS = { '': 'grid', 12: 'tree', 14: 'bank', 15: 'balloon', 25: 'signpost-split', 28: 'bicycle', 32: 'building', 38: 'bag', 39: 'cup-hot' };
// 상세 정보(detailIntro2) 항목: 콘텐츠 유형마다 필드 이름이 달라서 같은 라벨로 묶어 표시
export const INFO_FIELDS = { infocenter: '문의', infocenterculture: '문의', infocenterleports: '문의', infocenterlodging: '문의', infocentershopping: '문의', infocenterfood: '문의', sponsor1tel: '문의', tel: '문의',
  eventstartdate: '시작일', eventenddate: '종료일', eventplace: '행사 장소', playtime: '공연 시간', usetime: '이용 시간', usetimeculture: '이용 시간', usetimeleports: '이용 시간', opentime: '영업 시간', opentimefood: '영업 시간',
  restdate: '쉬는 날', restdateculture: '쉬는 날', restdateleports: '쉬는 날', restdateshopping: '쉬는 날', restdatefood: '쉬는 날', usefee: '이용 요금', usefeeleports: '이용 요금', usetimefestival: '이용 요금',
  checkintime: '체크인', checkouttime: '체크아웃', roomcount: '객실 수', reservationlodging: '예약 안내', firstmenu: '대표 메뉴', treatmenu: '취급 메뉴', packing: '포장',
  distance: '코스 거리', taketime: '소요 시간', parking: '주차', parkingculture: '주차', parkingleports: '주차', parkinglodging: '주차', parkingshopping: '주차', parkingfood: '주차', chkpet: '반려동물' };

export const toPlace = item => ({
  no: Number(item.no), contentid: String(item.contentId ?? 'no' + item.no),
  contenttypeid: String(item.contentTypeId ?? ''), title: item.title || '',
  firstimage: item.firstImage1 || '', firstimage2: item.firstImage2 || '',
  mapy: item.latitude, mapx: item.longitude,
  addr1: item.addr1 || '', addr2: item.addr2 || '', tel: item.tel || '',
})
export const toPoint = place => ({ lat: Number(place.mapy), lng: Number(place.mapx) })
export const hasCoordinates = point => Number.isFinite(point.lat) && Number.isFinite(point.lng) && point.lat !== 0 && point.lng !== 0 && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180
export const formatKm = km => km < 1 ? Math.round(km * 1000) + 'm' : km.toFixed(km < 10 ? 1 : 0) + 'km'
export const toText = html => new DOMParser().parseFromString(String(html || '').replace(/<br\s*\/?>/gi, '\n'), 'text/html').body.textContent.replace(/\n{3,}/g, '\n\n').trim()
