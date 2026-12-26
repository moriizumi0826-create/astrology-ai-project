import {PREFECTURES} from './alignment-prefectures.mjs'

// JST。都道府県名で再検索して代表地点に変わらないよう、初期地点を別の選択肢にする。
export const initialPrefecture = '埼玉県'
export const initialBirth = Object.freeze({
  date: '1984-08-26', time: '19:20', place: initialPrefecture+'・初期',
  latitude: 35.8078, longitude: 139.7241
})
const {place, latitude, longitude} = initialBirth
export const birthPlaces = [{name: place, latitude, longitude}, ...PREFECTURES]
export const birthPlace = name => birthPlaces.find(p => p.name === name)
export const initialCoords = `北緯${latitude}・東経${longitude}`
export const isInitial = b => !b.unknown && b.place === place &&
  b.date === initialBirth.date && b.time === initialBirth.time
