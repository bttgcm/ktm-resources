export interface Venue {
  id: string
  name: string
  category: string
  description: string | null
  lat: number
  lng: number
  created_by: string
  created_at: string
}

export interface VenueComment {
  id: string
  venue_id: string
  user_id: string
  body: string
  created_at: string
}

// Comments on GPX tracks; tracks are files, referenced by file name.
export interface TrackComment {
  id: string
  track_file: string
  user_id: string
  body: string
  created_at: string
}
